import type { DatabasePool } from '@torneos/db';
import type { PublicLiveScore } from '@torneos/shared';
import type { PoolClient } from 'pg';

export const liveRecordJoin = `LEFT JOIN match_record_outbox live ON live.organization_id=r.organization_id
  AND live.match_id=r.match_id AND live.kind='match.live' AND live.revision=r.revision AND r.live_started_at IS NOT NULL`;

export async function publicLiveScores(db: DatabasePool | PoolClient, organizationId: string, categoryId: string | null = null) {
  const { rows } = await db.query<PublicLiveScore>(`SELECT m.id "matchId",t.id "tournamentId",r.revision,
      live.payload->'score' score,live.payload->'shootout' shootout
    FROM match_records r
    ${liveRecordJoin}
    JOIN draft_matches m ON m.organization_id=r.organization_id AND m.id=r.match_id AND m.archived_at IS NULL
    JOIN matchdays md ON md.organization_id=m.organization_id AND md.id=m.matchday_id AND md.status='published' AND md.archived_at IS NULL
    JOIN categories c ON c.organization_id=m.organization_id AND c.id=m.category_id AND c.status='published'
    JOIN editions ed ON ed.organization_id=c.organization_id AND ed.id=c.edition_id AND ed.status='published'
    JOIN tournaments t ON t.organization_id=ed.organization_id AND t.id=ed.tournament_id AND t.status='published'
    JOIN organizations o ON o.id=t.organization_id AND o.status='active'
    JOIN team_entries he ON he.organization_id=m.organization_id AND he.id=m.home_entry_id AND he.status='active' AND he.public_visible
    JOIN team_entries ae ON ae.organization_id=m.organization_id AND ae.id=m.away_entry_id AND ae.status='active' AND ae.public_visible
    JOIN LATERAL (SELECT snapshot FROM matchday_publications p WHERE p.organization_id=md.organization_id AND p.matchday_id=md.id
      ORDER BY revision DESC LIMIT 1) published ON published.snapshot @> jsonb_build_array(jsonb_build_object('id',m.id::text))
    WHERE r.organization_id=$1 AND r.live_started_at IS NOT NULL AND live.id IS NOT NULL AND ($2::uuid IS NULL OR c.id=$2)`,
  [organizationId, categoryId]);
  return rows;
}
