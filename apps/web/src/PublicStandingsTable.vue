<script setup lang="ts">
import type { PublicStandingRow, PublicStandingTotals } from './public-display.ts';
import PublicStandingPosition from './PublicStandingPosition.vue';
import PublicTeamLink from './PublicTeamLink.vue';
import TeamCrest from './TeamCrest.vue';

defineProps<{ rows: PublicStandingRow[]; organizationId?: string; publicDraw?: boolean; group?: string }>();
const emit = defineEmits<{ openTeam: [entryId: string] }>();
const details = [
  { key: 'wins', label: 'V', name: 'Victorias' },
  { key: 'draws', label: 'E', name: 'Empates' },
  { key: 'losses', label: 'D', name: 'Derrotas' },
  { key: 'goalsFor', label: 'GF', name: 'Goles a favor' },
  { key: 'goalsAgainst', label: 'GC', name: 'Goles en contra' },
] as const satisfies ReadonlyArray<{ key: keyof PublicStandingTotals; label: string; name: string }>;
</script>

<template>
  <section class="standings-table" :aria-label="group || 'Clasificación'">
    <h2 v-if="group">{{ group }}</h2>
    <table>
      <thead>
        <tr>
          <th scope="col" class="rank-cell"><span class="sr-only">Puesto</span></th>
          <th scope="col" class="team-cell">Equipo</th>
          <th scope="col" class="stat-cell"><abbr title="Partidos jugados">PJ</abbr></th>
          <th v-for="column in details" :key="column.key" scope="col" class="stat-cell detail-cell">
            <abbr :title="column.name">{{ column.label }}</abbr>
          </th>
          <th scope="col" class="stat-cell"><abbr title="Diferencia de goles">DG</abbr></th>
          <th scope="col" class="stat-cell"><abbr title="Puntos">Pts</abbr></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td class="rank-cell"><PublicStandingPosition :position="row.position" :empty="row.emptyPosition" :qualified="row.qualified" :shared="row.shared" /></td>
          <th scope="row" class="team-cell" :aria-label="row.team.name">
            <PublicTeamLink :entry-id="row.team.entryId" :name="row.team.name" content-label @open="emit('openTeam',$event)">
              <TeamCrest size="sm" :name="row.team.name" :team-id="row.team.teamId ?? undefined" :organization-id="organizationId"
                :public-draw="publicDraw" :color="row.team.color ?? undefined" :has-shield="row.team.hasShield" />
              <span>{{ row.team.name }}</span>
            </PublicTeamLink>
            <dl v-if="row.totals" class="compact-stats">
              <div v-for="column in details" :key="column.key">
                <dt><abbr :title="column.name">{{ column.label }}</abbr></dt>
                <dd>{{ row.totals[column.key] ?? '—' }}</dd>
              </div>
            </dl>
          </th>
          <td class="stat-cell">{{ row.totals?.played ?? '—' }}</td>
          <td v-for="column in details" :key="column.key" class="stat-cell detail-cell">{{ row.totals?.[column.key] ?? '—' }}</td>
          <td class="stat-cell">{{ row.totals?.goalDifference ?? '—' }}</td>
          <td class="stat-cell"><b>{{ row.totals?.points ?? '—' }}</b></td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.standings-table{container:standings / inline-size}
.standings-table+.standings-table{margin-top:20px}
h2{margin:12px 0 4px;color:#153b31;font-size:.87rem}
table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:.77rem;font-variant-numeric:tabular-nums}
thead{color:#4d6b5e;font-size:.68rem}
thead th{font-weight:650}
td,th{padding:4px 2px;text-align:center;border-bottom:1px solid #e5ede8}
abbr{text-decoration:none}
.rank-cell{width:32px;padding-inline-start:0}
.team-cell{text-align:start;padding-inline-start:0}
.stat-cell{width:clamp(1.5rem,8cqi,3rem);overflow-wrap:anywhere}
.detail-cell{display:none}
tbody tr:focus-within{background:#f4f9f6}
.public-team-link{display:flex;align-items:center;gap:7px;min-height:44px;overflow-wrap:anywhere;line-height:1.25}
.public-team-link span{min-width:0}

.compact-stats{
  display:flex;
  flex-wrap:wrap;
  gap:2px 8px;
  margin:-3px 0 6px 34px;
  color:#4d6b5e;
  font-size:.69rem;
  font-weight:550;
}
.compact-stats div{display:flex;align-items:baseline;gap:3px;min-width:0}
.compact-stats dd{margin:0;color:#14242c;font-weight:700;overflow-wrap:anywhere}

@container standings (min-width:34rem){
  .stat-cell{width:clamp(1.75rem,5.5cqi,3rem)}
  .detail-cell{display:table-cell}
  .compact-stats{display:none}
}
</style>
