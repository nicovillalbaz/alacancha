import type { DatabasePool } from '@torneos/db';

type MatchLink = { home: string; away: string; date: string | null; href: string };
type Cup = { organization_id: string; tournament_id: string; position?: boolean; official: boolean; announced_categories?: string[] };
const limit = 4;

export async function publicOpeningMatches(pool: DatabasePool, cup: Cup, path: string): Promise<MatchLink[]> {
  if (cup.position) {
    type Draw = {
      slots: Array<{ slot_code: string; team_name: string | null }>;
      games: Array<{ code: string; stage: string; jornada_no: number | null; planned_date: string | null; home_ref: string; away_ref: string }>;
    };
    const { rows: [row] } = await pool.query<{ snapshot: Draw }>(`SELECT p.snapshot
      FROM fixture_position_publications p JOIN fixture_position_blueprints b
        ON b.organization_id=p.organization_id AND b.id=p.blueprint_id
      JOIN categories c ON c.organization_id=b.organization_id AND c.id=b.category_id
      JOIN editions e ON e.organization_id=c.organization_id AND e.id=c.edition_id
      WHERE p.organization_id=$1 AND e.tournament_id=$2
      ORDER BY p.revision DESC,p.published_at DESC,p.id DESC LIMIT 1`, [cup.organization_id, cup.tournament_id]);
    if (!row?.snapshot) return [];
    const { games, slots } = row.snapshot;
    const names = new Map(slots.map(slot => [slot.slot_code, slot.team_name]));
    return games.filter(game => game.stage === 'groups')
      .sort((a, b) => (a.jornada_no ?? 0) - (b.jornada_no ?? 0))
      .flatMap(game => {
        const home = names.get(game.home_ref), away = names.get(game.away_ref);
        return home && away ? [{ home, away, date: game.planned_date, href: `${path}?partido=${encodeURIComponent(game.code)}` }] : [];
      }).slice(0, limit);
  }
  if (cup.official) {
    const { rows } = await pool.query<{ id: string; home: string; away: string; date: string | null }>(`SELECT
      item->>'id' id, item->>'home_name' home, item->>'away_name' away, item->>'match_date' date
      FROM editions e JOIN matchdays md ON md.organization_id=e.organization_id AND md.edition_id=e.id
      JOIN LATERAL (SELECT snapshot FROM matchday_publications p WHERE p.organization_id=md.organization_id
        AND p.matchday_id=md.id ORDER BY p.revision DESC LIMIT 1) p ON true
      CROSS JOIN LATERAL jsonb_array_elements(p.snapshot) WITH ORDINALITY AS games(item, sort_order)
      JOIN team_entries h ON h.organization_id=e.organization_id AND h.id=(item->>'home_entry_id')::uuid
      JOIN team_entries a ON a.organization_id=e.organization_id AND a.id=(item->>'away_entry_id')::uuid
      JOIN categories c ON c.organization_id=e.organization_id AND c.id=h.category_id AND c.id=a.category_id
      WHERE e.organization_id=$1 AND e.tournament_id=$2 AND e.status='published' AND c.status='published' AND c.edition_id=e.id
        AND md.status='published' AND md.archived_at IS NULL AND h.status='active' AND a.status='active'
        AND h.public_visible AND a.public_visible
      ORDER BY md.ordinal, sort_order LIMIT $3`, [cup.organization_id, cup.tournament_id, limit]);
    if (rows.length) return rows.filter(match => match.id && match.home && match.away)
      .map(match => ({ ...match, href: `${path}?partido=${encodeURIComponent(match.id)}` }));
  }
  const category = cup.announced_categories?.[0];
  if (!category) return [];
  type Round = { ordinal: number; date?: string; matches: Array<{ homeEntryId: string; awayEntryId: string }> };
  const { rows } = await pool.query<{ snapshot: { rounds: Round[] }; entry_id: string; name: string }>(`SELECT p.snapshot,e.id entry_id,t.name
    FROM undated_fixture_plans plan
    JOIN LATERAL (SELECT snapshot FROM undated_fixture_publications p WHERE p.organization_id=plan.organization_id
      AND p.plan_id=plan.id ORDER BY p.revision DESC LIMIT 1) p ON true
    JOIN team_entries e ON e.organization_id=plan.organization_id AND e.category_id=plan.category_id
    JOIN teams t ON t.organization_id=e.organization_id AND t.id=e.team_id
    WHERE plan.organization_id=$1 AND plan.category_id=$2 AND e.status='active' AND e.public_visible`, [cup.organization_id, category]);
  if (!rows[0]?.snapshot) return [];
  const names = new Map(rows.map(team => [team.entry_id, team.name]));
  return rows[0].snapshot.rounds.flatMap(round => round.matches.flatMap(match => {
    const home = names.get(match.homeEntryId), away = names.get(match.awayEntryId);
    return home && away ? [{ home, away, date: round.date || null,
      href: `${path}?cruce=${encodeURIComponent(`${round.ordinal}.${match.homeEntryId}`)}` }] : [];
  })).slice(0, limit);
}
