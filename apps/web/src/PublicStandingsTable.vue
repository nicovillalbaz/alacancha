<script setup lang="ts">
import type { PublicStandingRow } from './public-display.ts';
import PublicStandingPosition from './PublicStandingPosition.vue';
import PublicTeamLink from './PublicTeamLink.vue';
import TeamCrest from './TeamCrest.vue';

defineProps<{ rows: PublicStandingRow[]; organizationId?: string; publicDraw?: boolean; group?: string }>();
const emit = defineEmits<{ openTeam: [entryId: string] }>();
</script>

<template>
  <section class="standings-table" :aria-label="group || 'Clasificación'">
    <h2 v-if="group">{{ group }}</h2>
    <table>
      <thead><tr><th scope="col" colspan="2">Equipo</th><th scope="col">PJ</th><th scope="col">DG</th><th scope="col">Pts</th></tr></thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td><PublicStandingPosition :position="row.position" :empty="row.emptyPosition" :qualified="row.qualified" :shared="row.shared" /></td>
          <th scope="row">
            <PublicTeamLink :entry-id="row.team.entryId" :name="row.team.name" content-label @open="emit('openTeam',$event)">
              <TeamCrest size="sm" :name="row.team.name" :team-id="row.team.teamId ?? undefined" :organization-id="organizationId"
                :public-draw="publicDraw" :color="row.team.color ?? undefined" :has-shield="row.team.hasShield" />
              <span>{{ row.team.name }}</span>
            </PublicTeamLink>
          </th>
          <td>{{ row.played ?? '—' }}</td><td>{{ row.difference ?? '—' }}</td><td><b>{{ row.points ?? '—' }}</b></td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.standings-table+.standings-table{margin-top:20px}
h2{margin:12px 0 4px;color:#153b31;font-size:.87rem}
table{width:100%;border-collapse:collapse;font-size:.77rem;font-variant-numeric:tabular-nums}
thead{color:#4d6b5e;font-size:.68rem}
thead th{font-weight:650}
thead th:first-child{text-align:left}
td,th{padding:4px 3px;text-align:center;border-bottom:1px solid #e5ede8}
tbody td:first-child{width:32px;padding-left:0}
tbody td:nth-child(n+3){width:clamp(28px,7vw,48px)}
tbody td:last-child,thead th:last-child{padding-right:0}
tbody th{padding-left:0;text-align:left}
tbody tr:focus-within{background:#f4f9f6}
.public-team-link{display:flex;align-items:center;gap:7px;min-height:42px;overflow-wrap:anywhere;line-height:1.25}
</style>
