import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { audit } from '@torneos/db';
import { projectMatchJournal, type MatchJournalEvent } from '@torneos/shared';
import { canonicalRegistrationId, registrationMerges } from './player-registration-merges.ts';

type Member = {
  registrationId: string;
  playerId: string;
  givenNames: string;
  familyNames: string;
  birthDate: string | null;
  registrationNumber: string | null;
  originKind: string;
};
type Version = {
  id: string;
  version: number;
  status: string;
  snapshot: Member[];
  submit_reason: string;
  submitted_by: string;
  submitted_at: Date;
};

export async function includeQuickPlayers(
  client: PoolClient, organizationId: string, entryId: string, registrationIds: string[], actorId: string, reason: string,
) {
  await client.query('SELECT id FROM team_entries WHERE organization_id=$1 AND id=$2 FOR UPDATE', [organizationId, entryId]);
  const { rows: [latest] } = await client.query<Version>(`SELECT * FROM good_faith_versions
    WHERE organization_id=$1 AND entry_id=$2 ORDER BY version DESC LIMIT 1`, [organizationId, entryId]);
  const { rows: [approved] } = await client.query<Version>(`SELECT * FROM good_faith_versions
    WHERE organization_id=$1 AND entry_id=$2 AND status='approved' ORDER BY version DESC LIMIT 1`, [organizationId, entryId]);
  const approvedMembers = approved?.snapshot ?? [];
  const missingIds = registrationIds.filter(id => !approvedMembers.some(member => member.registrationId === id));
  if (!missingIds.length) return false;

  const { rows: additions } = await client.query<Member>(`SELECT pr.id "registrationId",pr.player_id "playerId",p.given_names "givenNames",
    p.family_names "familyNames",to_char(p.birth_date,'YYYY-MM-DD') "birthDate",pr.registration_number "registrationNumber",pr.origin_kind "originKind"
    FROM player_registrations pr JOIN players p ON p.organization_id=pr.organization_id AND p.id=pr.player_id
    WHERE pr.organization_id=$1 AND pr.entry_id=$2 AND pr.id=ANY($3::uuid[]) AND pr.status='approved' AND pr.reverted_at IS NULL
    ORDER BY pr.created_at,pr.id`, [organizationId, entryId, missingIds]);
  if (!additions.length) return false;

  const versionId = randomUUID(), version = (latest?.version ?? 0) + 1;
  const approvedSnapshot = [...approvedMembers, ...additions];
  await client.query(`INSERT INTO good_faith_versions(id,organization_id,entry_id,version,status,snapshot,submit_reason,submitted_by,review_reason,reviewed_by,reviewed_at)
    VALUES($1,$2,$3,$4,'approved',$5,$6,$7,$6,$7,now())`, [versionId, organizationId, entryId, version, JSON.stringify(approvedSnapshot), reason, actorId]);
  await audit(client, actorId, organizationId, 'good_faith.approved_by_match', versionId, reason, null,
    { entryId, version, registrationIds: additions.map(member => member.registrationId) });

  if (latest?.status === 'submitted') {
    const pendingId = randomUUID();
    const pendingSnapshot = [...latest.snapshot, ...additions.filter(member => !latest.snapshot.some(pending => pending.registrationId === member.registrationId))];
    const superseded = 'La misma revisión continúa en una versión que incluye el alta por partido.';
    await client.query(`UPDATE good_faith_versions SET status='observed',review_reason=$2,reviewed_by=$3,reviewed_at=now() WHERE id=$1`,
      [latest.id, superseded, actorId]);
    await client.query(`INSERT INTO good_faith_versions(id,organization_id,entry_id,version,snapshot,submit_reason,submitted_by,submitted_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [pendingId, organizationId, entryId, version + 1, JSON.stringify(pendingSnapshot), latest.submit_reason, latest.submitted_by, latest.submitted_at]);
    await audit(client, actorId, organizationId, 'good_faith.review_carried_forward', latest.id, superseded, { version: latest.version },
      { entryId, version: version + 1, id: pendingId });
  }
  return true;
}

export async function approveMatchEventPlayers(
  client: PoolClient, organizationId: string, matchId: string, events: MatchJournalEvent[], actorId: string,
): Promise<string[]> {
  const { rows: [match] } = await client.query<{home_entry_id:string;away_entry_id:string}>(
    'SELECT home_entry_id,away_entry_id FROM draft_matches WHERE organization_id=$1 AND id=$2', [organizationId, matchId]);
  if (!match) return [];

  const active = projectMatchJournal(events, match.home_entry_id, match.away_entry_id).active;
  if (!active.some(event => event.registrationId || event.relatedRegistrationId)) return [];

  const entries = [match.home_entry_id, match.away_entry_id].sort();
  const merges = await registrationMerges(client, organizationId, {entryIds: entries});
  const approved: string[] = [];
  for (const entryId of entries) {
    const ids = [...new Set(active.filter(event => event.teamEntryId === entryId)
      .flatMap(event => [event.registrationId, event.relatedRegistrationId])
      .filter((id): id is string => !!id)
      .map(id => canonicalRegistrationId(merges, id)))];
    if (!ids.length) continue;

    await client.query('SELECT id FROM team_entries WHERE organization_id=$1 AND id=$2 FOR UPDATE', [organizationId, entryId]);
    const { rows } = await client.query<{id:string}>(`UPDATE player_registrations SET status='approved',revision=revision+1,updated_at=now()
      WHERE organization_id=$1 AND entry_id=$2 AND id=ANY($3::uuid[]) AND reverted_at IS NULL AND status IN ('draft','submitted') RETURNING id`,
    [organizationId, entryId, ids]);
    const approvedIds = rows.map(player => player.id);
    if (!approvedIds.length) continue;

    await client.query(`INSERT INTO player_publications(organization_id,registration_id,visible,reason,decided_by)
      SELECT pr.organization_id,pr.id, (p.birth_date IS NULL OR p.birth_date<=(CURRENT_DATE-INTERVAL '18 years')::date),
        CASE WHEN p.birth_date>(CURRENT_DATE-INTERVAL '18 years')::date THEN 'Nombre deportivo reservado por edad'
          ELSE 'Nombre publicado con el acta oficial del partido' END,$3
      FROM player_registrations pr JOIN players p ON p.organization_id=pr.organization_id AND p.id=pr.player_id
      WHERE pr.organization_id=$1 AND pr.id=ANY($2::uuid[]) ON CONFLICT (organization_id,registration_id) DO NOTHING`,
    [organizationId, approvedIds, actorId]);
    for (const id of approvedIds) await audit(client, actorId, organizationId, 'match.player_approved', id,
      'Jugador incorporado por acta oficial', null, {matchId, entryId});
    await includeQuickPlayers(client, organizationId, entryId, approvedIds, actorId, 'Alta aprobada con el acta oficial');
    approved.push(...approvedIds);
  }
  return approved;
}
