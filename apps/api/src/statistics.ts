import { createHash } from 'node:crypto';
import type { DatabasePool } from '@torneos/db';
import { deriveOfficialStatistics, ruleSchema, type OfficialStatMatch, type PlayerStat, type StatEntry } from '@torneos/shared';
import { attributeMatchEvents, canonicalRegistrationId, registrationMerges } from './player-registration-merges.ts';
import { publicPlayerName } from './public-team-roster.ts';

export interface CategoryStatistics {
  categoryId: string;
  phaseMode: 'league' | 'groups' | 'knockout' | null;
  ruleVersion: number;
  entries: StatEntry[];
  officialMatches: number;
  tableMatches: number;
  tables: ReturnType<typeof deriveOfficialStatistics>['tables'];
  defense: Array<{entryId:string;played:number;goalsAgainst:number;goalsFor:number}>;
  players: ReturnType<typeof deriveOfficialStatistics>['players'];
  sourceKey: string;
}

export async function categoryStatistics(pool: DatabasePool, organizationId: string, categoryId: string, force = false): Promise<CategoryStatistics | null> {
  const { rows: [category] } = await pool.query('SELECT id FROM categories WHERE organization_id=$1 AND id=$2', [organizationId, categoryId]);
  if (!category) return null;
  const { rows: [phase] } = await pool.query("SELECT id,mode,rule_version,status FROM fixture_phases WHERE organization_id=$1 AND category_id=$2", [organizationId, categoryId]);
  const { rows: [rule] } = await pool.query('SELECT version,rules FROM rule_versions WHERE organization_id=$1 AND category_id=$2 AND version=coalesce($3::integer,(SELECT max(version) FROM rule_versions WHERE organization_id=$1 AND category_id=$2 AND status=\'published\'))', [organizationId, categoryId, phase?.rule_version ?? null]);
  if (!rule) return { categoryId, phaseMode: phase?.mode ?? null, ruleVersion: 0, entries: [], officialMatches: 0, tableMatches: 0, tables: [], defense: [], players: [], sourceKey: '0'.repeat(64) };
  const rules = ruleSchema.parse(rule.rules);
  const { rows: entryRows } = await pool.query(`SELECT e.id,t.name,
      CASE WHEN $3::text='groups' THEN g.group_no ELSE NULL END group_no
    FROM team_entries e JOIN teams t ON t.organization_id=e.organization_id AND t.id=e.team_id
    LEFT JOIN fixture_group_entries g ON g.organization_id=e.organization_id AND g.entry_id=e.id AND g.phase_id=$4::uuid
    WHERE e.organization_id=$1 AND e.category_id=$2 AND e.status='active'
      AND ($4::uuid IS NULL OR $5::text<>'generated' OR g.entry_id IS NOT NULL OR
        EXISTS(SELECT 1 FROM draft_matches m WHERE m.organization_id=e.organization_id AND m.fixture_phase_id=$4 AND (m.home_entry_id=e.id OR m.away_entry_id=e.id)) OR
        EXISTS(SELECT 1 FROM fixture_byes b JOIN fixture_rounds r ON r.organization_id=b.organization_id AND r.id=b.round_id WHERE b.organization_id=e.organization_id AND r.phase_id=$4 AND b.entry_id=e.id))
    ORDER BY group_no NULLS FIRST,t.name,e.id`, [organizationId, categoryId, phase?.mode ?? null, phase?.id ?? null, phase?.status ?? null]);
  const entries: StatEntry[] = !phase || phase.status === 'generated' ? entryRows.map(row => ({ id: row.id, name: row.name, groupNo: row.group_no })) : [];
  const { rows: matchRows } = await pool.query(`SELECT m.id,m.home_entry_id,m.away_entry_id,m.fixture_phase_id,m.competition_stage,r.approval_id,a.snapshot,
      fr.group_no,hl.snapshot home_lineup,al.snapshot away_lineup,r.roster_snapshot
    FROM draft_matches m JOIN match_records r ON r.organization_id=m.organization_id AND r.match_id=m.id AND r.approval_id IS NOT NULL
    JOIN match_acta_snapshots a ON a.organization_id=r.organization_id AND a.id=r.approval_id AND a.kind='approved'
    LEFT JOIN lineup_versions hl ON hl.organization_id=r.organization_id AND hl.id=r.home_lineup_id
    LEFT JOIN lineup_versions al ON al.organization_id=r.organization_id AND al.id=r.away_lineup_id
    LEFT JOIN fixture_rounds fr ON fr.organization_id=m.organization_id AND fr.id=m.fixture_round_id
    WHERE m.organization_id=$1 AND m.category_id=$2 ORDER BY m.id`, [organizationId, categoryId]);
  const merges = matchRows.length ? await registrationMerges(pool,organizationId,{categoryId}) : new Map<string,string>();
  const rosterIds = (players: Array<{registrationId:string}>) =>
    [...new Set(players.map(player => canonicalRegistrationId(merges,player.registrationId)))];
  const matches: OfficialStatMatch[] = matchRows.map(row => ({
    id: row.id, homeEntryId: row.home_entry_id, awayEntryId: row.away_entry_id,
    groupNo: phase?.mode === 'groups' && row.fixture_phase_id === phase.id ? row.group_no : null,
    tableEligible: row.competition_stage === 'initial' && (!phase ? row.fixture_phase_id === null : phase.status === 'generated' && phase.mode !== 'knockout' && row.fixture_phase_id === phase.id),
    score: row.snapshot.score, events: attributeMatchEvents(row.snapshot.events,merges),
    homeRoster: rosterIds(row.roster_snapshot?.home?.length ? row.roster_snapshot.home : row.home_lineup?.players || []),
    awayRoster: rosterIds(row.roster_snapshot?.away?.length ? row.roster_snapshot.away : row.away_lineup?.players || []),
  }));
  const { rows: adjustments } = await pool.query('SELECT id,entry_id,points_delta FROM standing_adjustments WHERE organization_id=$1 AND category_id=$2 ORDER BY decided_at,id', [organizationId, categoryId]);
  const pointAdjustments = new Map<string,number>();
  for (const item of adjustments) pointAdjustments.set(item.entry_id, (pointAdjustments.get(item.entry_id) || 0) + item.points_delta);
  const sourceKey = createHash('sha256').update(JSON.stringify({ projectionVersion: 8, phase: phase?.id ?? null, version: rule.version, entries: entries.map(entry => [entry.id, entry.name, entry.groupNo]), approvals: matchRows.map(row => [row.id, row.approval_id]), adjustments: adjustments.map(item => [item.id,item.entry_id,item.points_delta]) })).digest('hex');
  const { rows: [cached] } = await pool.query('SELECT source_key,projection FROM category_statistics WHERE organization_id=$1 AND category_id=$2', [organizationId, categoryId]);
  const cacheKey = merges.size ? createHash('sha256').update(JSON.stringify([sourceKey,[...merges]])).digest('hex') : sourceKey;
  const previous = cached?.projection as CategoryStatistics | undefined;
  if (!force && cached?.source_key === cacheKey && previous?.defense?.every(row => Number.isInteger(row.goalsFor))) return previous;
  const derived = deriveOfficialStatistics(entries, matches, rules, pointAdjustments);
  const defenseByEntry=new Map(entries.map(entry=>[entry.id,{entryId:entry.id,played:0,goalsAgainst:0,goalsFor:0}]));
  for(const match of matches){
    const home=defenseByEntry.get(match.homeEntryId),away=defenseByEntry.get(match.awayEntryId);
    if(home){home.played++;home.goalsAgainst+=match.score.away;home.goalsFor+=match.score.home;}
    if(away){away.played++;away.goalsAgainst+=match.score.home;away.goalsFor+=match.score.away;}
  }
  const tableMatches = matches.filter(match => match.tableEligible).length;
  const projection: CategoryStatistics = { categoryId, phaseMode: phase?.mode ?? null, ruleVersion: rule.version, entries, officialMatches: matches.length, tableMatches, tables: derived.tables, defense:[...defenseByEntry.values()], players: derived.players, sourceKey };
  await pool.query(`INSERT INTO category_statistics(organization_id,category_id,source_key,projection) VALUES($1,$2,$3,$4)
    ON CONFLICT(organization_id,category_id) DO UPDATE SET source_key=excluded.source_key,projection=excluded.projection,calculated_at=now()`, [organizationId, categoryId, cacheKey, JSON.stringify(projection)]);
  return projection;
}

export async function playerStatNames(pool: DatabasePool, organizationId: string, registrationIds: string[]) {
  type Name = { registrationId: string; name: string; publicName: boolean; shirtNumber:number|null };
  if (!registrationIds.length) return new Map<string,Name>();
  const { rows } = await pool.query(`WITH RECURSIVE resolved AS (
    SELECT pr.id AS source_id,pr.id,pr.merged_into_registration_id,ARRAY[pr.id] AS path
    FROM player_registrations pr WHERE pr.organization_id=$1 AND pr.id=ANY($2::uuid[])
    UNION ALL
    SELECT resolved.source_id,pr.id,pr.merged_into_registration_id,resolved.path||pr.id
    FROM resolved JOIN player_registrations pr ON pr.organization_id=$1 AND pr.id=resolved.merged_into_registration_id
    WHERE NOT pr.id=ANY(resolved.path)
  )
  SELECT resolved.source_id,pr.id,pr.shirt_number,p.given_names,p.family_names,(${publicPlayerName}) public_name
  FROM resolved JOIN player_registrations pr ON pr.organization_id=$1 AND pr.id=resolved.id
  JOIN players p ON p.organization_id=pr.organization_id AND p.id=pr.player_id
  LEFT JOIN player_publications pub ON pub.organization_id=pr.organization_id AND pub.registration_id=pr.id
  WHERE resolved.merged_into_registration_id IS NULL`, [organizationId, registrationIds]);
  return new Map<string,Name>(rows.map(row => [row.source_id, {
    registrationId:row.id, name:`${row.given_names} ${row.family_names}`, publicName:row.public_name, shirtNumber:row.shirt_number,
  }]));
}

type ScorerStat = Pick<PlayerStat, 'registrationId' | 'entryId' | 'goals'> & Partial<PlayerStat>;
type ScorerRegistration = { id:string; player_id:string; entry_id:string; name:string; public_name:boolean; active_registration:boolean; team_public:boolean };
type TournamentScorer = PlayerStat & {name:string; publicName:boolean; teamGoals?:Array<{entryId:string;goals:number}>; sourceRegistrationIds:string[]};

/** Combina los goles de una identidad dentro de la categoría y conserva su atribución a cada equipo. */
export async function tournamentScorers(pool: DatabasePool, organizationId: string, categoryId: string, players: ScorerStat[], publicOnly: boolean) {
  const goalIds = players.filter(player => player.goals > 0).map(player => player.registrationId);
  if (!goalIds.length) return {scorers: [] as TournamentScorer[], unlistedGoals: 0};

  const {rows} = await pool.query<ScorerRegistration>(`WITH identities AS (
      SELECT DISTINCT pr.player_id FROM player_registrations pr JOIN team_entries e ON e.organization_id=pr.organization_id AND e.id=pr.entry_id
      WHERE pr.organization_id=$1 AND e.category_id=$2 AND pr.id=ANY($3::uuid[])
    )
    SELECT pr.id,pr.player_id,pr.entry_id,p.given_names||' '||p.family_names name,(${publicPlayerName}) public_name,
      (e.status='active' AND e.public_visible) team_public,
      (pr.reverted_at IS NULL AND pr.status='approved' AND e.status='active' AND
        (movement.id IS NULL OR (movement.status='approved' AND movement.starts_on<=CURRENT_DATE AND (movement.ends_on IS NULL OR movement.ends_on>=CURRENT_DATE)))) active_registration
    FROM player_registrations pr JOIN identities i ON i.player_id=pr.player_id
    JOIN team_entries e ON e.organization_id=pr.organization_id AND e.id=pr.entry_id
    JOIN players p ON p.organization_id=pr.organization_id AND p.id=pr.player_id
    LEFT JOIN player_publications pub ON pub.organization_id=pr.organization_id AND pub.registration_id=pr.id
    LEFT JOIN LATERAL (SELECT id,status,starts_on,ends_on FROM player_movements WHERE organization_id=pr.organization_id AND registration_id=pr.id
      ORDER BY declared_at DESC,id DESC LIMIT 1) movement ON true
    WHERE pr.organization_id=$1 AND e.category_id=$2 AND pr.merged_into_registration_id IS NULL
    ORDER BY active_registration DESC,movement.starts_on DESC NULLS LAST,pr.created_at DESC,pr.id`, [organizationId, categoryId, goalIds]);
  const byRegistration = new Map(rows.map(row => [row.id, row]));
  const contributing = new Set(goalIds);
  const display = new Map<string, ScorerRegistration>();
  for (const row of rows) {
    if (publicOnly && !row.public_name) continue;
    if (row.active_registration && (!publicOnly || row.team_public) && !display.has(row.player_id)) display.set(row.player_id, row);
  }
  for (const row of rows) {
    if (contributing.has(row.id) && (!publicOnly || row.public_name) && !display.has(row.player_id)) display.set(row.player_id, row);
  }

  const byPlayer = new Map<string, {scorer:TournamentScorer; teams:Map<string,number>}>();
  let unlistedGoals = 0;
  for (const player of players) {
    const registration = byRegistration.get(player.registrationId);
    if (!registration || !registration.public_name) unlistedGoals += player.goals;
    if (!registration || (publicOnly && !registration.public_name)) continue;
    const current = display.get(registration.player_id);
    if (!current) continue;
    let result = byPlayer.get(registration.player_id);
    if (!result) {
      result = {scorer:{registrationId:current.id,entryId:current.entry_id,name:current.name,publicName:false,goals:0,penalties:0,ownGoals:0,yellowCards:0,redCards:0,appearances:0,sourceRegistrationIds:[]},teams:new Map()};
      byPlayer.set(registration.player_id, result);
    }
    const {scorer,teams} = result;
    scorer.goals += player.goals;
    scorer.penalties += player.penalties || 0;
    scorer.ownGoals += player.ownGoals || 0;
    scorer.yellowCards += player.yellowCards || 0;
    scorer.redCards += player.redCards || 0;
    scorer.appearances += player.appearances || 0;
    if (player.goals > 0) {
      scorer.publicName ||= registration.public_name;
      scorer.sourceRegistrationIds.push(player.registrationId);
      teams.set(player.entryId, (teams.get(player.entryId) || 0) + player.goals);
    }
  }
  const scorers = [...byPlayer.values()].filter(({scorer}) => scorer.goals > 0).map(({scorer,teams}) => {
    if (teams.size > 1 || !teams.has(scorer.entryId)) scorer.teamGoals = [...teams].map(([entryId,goals]) => ({entryId,goals})).sort((a,b)=>a.entryId.localeCompare(b.entryId));
    scorer.sourceRegistrationIds = [...new Set([scorer.registrationId,...scorer.sourceRegistrationIds])];
    return scorer;
  }).sort((a,b)=>b.goals-a.goals || a.name.localeCompare(b.name));
  return {scorers, unlistedGoals};
}

export async function withDocumentedTiebreaks(pool: DatabasePool, organizationId: string, projection: CategoryStatistics): Promise<CategoryStatistics> {
  const {rows}=await pool.query(`SELECT group_key,position,entry_order FROM standing_tiebreak_decisions
    WHERE organization_id=$1 AND category_id=$2 AND source_key=$3 ORDER BY decided_at DESC,id DESC`,[organizationId,projection.categoryId,projection.sourceKey]);
  const decisions=new Map<string,string[]>();
  for(const row of rows){const key=`${row.group_key}:${row.position}`;if(!decisions.has(key)) decisions.set(key,row.entry_order);}
  return {...projection,tables:projection.tables.map(table=>({ ...table, groups:table.groups.flatMap(group=>{
    if(!group.unresolved) return [group];
    const order=decisions.get(`${table.groupNo===null?'all':`group:${table.groupNo}`}:${group.position}`);
    if(!order || order.length!==group.teamIds.length || order.some(id=>!group.teamIds.includes(id))) return [group];
    return order.map((id,index)=>({position:group.position+index,teamIds:[id],unresolved:false}));
  })}))};
}
