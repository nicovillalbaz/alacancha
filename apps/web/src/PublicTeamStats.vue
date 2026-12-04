<script setup lang="ts">
import Icon from './Icon.vue';
import type { PublicTeamTotals } from './public-display.ts';
import { plainPublicClick, publicSectionHref } from './public-navigation.ts';

type Section = 'clasificacion' | 'goleadores';
defineProps<{
  position?: string;
  totals?: PublicTeamTotals;
  tournamentGoals?: Pick<PublicTeamTotals,'goalsFor'|'goalsAgainst'>;
  scorers: Array<{ name: string; goals: number }>;
  standingsHref?: string;
  hasScorersTable: boolean;
  loading: boolean;
  error: string;
}>();
const emit = defineEmits<{ navigate: [section: Section]; retry: [] }>();
const metrics = [
  { key: 'played', label: 'Jugados' },
  { key: 'wins', label: 'Victorias' },
  { key: 'draws', label: 'Empates' },
  { key: 'losses', label: 'Derrotas' },
  { key: 'goalsFor', label: 'Goles a favor' },
  { key: 'goalsAgainst', label: 'Goles en contra' },
  { key: 'goalDifference', label: 'Diferencia' },
  { key: 'points', label: 'Puntos' },
] as const satisfies ReadonlyArray<{key:keyof PublicTeamTotals;label:string}>;

function open(event: MouseEvent, section: Section) {
  if (!plainPublicClick(event) || !(event.currentTarget instanceof HTMLAnchorElement)) return;
  event.preventDefault();
  emit('navigate', section);
}
</script>

<template>
  <section class="team-stats" aria-label="Estadísticas del equipo">
    <p v-if="error" role="alert">{{ error }} <button class="text-action" type="button" @click="emit('retry')">Reintentar</button></p>
    <p v-else-if="loading" role="status">Cargando estadísticas…</p>
    <template v-else>
      <component :is="standingsHref ? 'a' : 'div'" :href="standingsHref" class="team-position" @click="open($event,'clasificacion')">
        <div><span>Posición actual</span><strong>{{ position || 'Por definir' }}</strong></div>
        <Icon v-if="standingsHref" name="arrow" />
      </component>
      <dl class="team-totals">
        <template v-for="metric in metrics" :key="metric.key">
          <div v-if="metric.key!=='points'||standingsHref||totals?.points!=null" :class="{'team-points':metric.key==='points'}">
            <dt>{{ metric.label }}</dt><dd>{{ totals?.[metric.key] ?? '—' }}</dd>
          </div>
        </template>
      </dl>
      <p v-if="totals && tournamentGoals && (totals.goalsFor!==tournamentGoals.goalsFor || totals.goalsAgainst!==tournamentGoals.goalsAgainst)" class="team-tournament-goals">
        Goles en todo el torneo · <strong>{{ tournamentGoals.goalsFor }}</strong> a favor · <strong>{{ tournamentGoals.goalsAgainst }}</strong> en contra
      </p>
      <component :is="hasScorersTable ? 'a' : 'div'" :href="hasScorersTable ? publicSectionHref('goleadores') : undefined" class="team-top" @click="open($event,'goleadores')">
        <div class="team-top-head"><h2>Máximos goleadores</h2><Icon v-if="hasScorersTable" name="arrow" /></div>
        <ol v-if="scorers.length">
          <li v-for="(player,index) in scorers" :key="index"><span>{{ player.name }}</span><strong>{{ player.goals }} {{ player.goals === 1 ? 'gol' : 'goles' }}</strong></li>
        </ol>
        <p v-else>Aún no hay goleadores publicados.</p>
      </component>
    </template>
  </section>
</template>

<style scoped>
.team-stats{padding:10px 0 28px;color:#10252b;font-size:.82rem;container:team-stats / inline-size}
.team-stats a{color:inherit;text-decoration:none}
.team-stats a:hover{background:#f4f9f6}
.team-stats a:focus-visible{outline:2px solid #15a36c;outline-offset:-2px}
.team-stats p{color:#587066;margin:10px 0;font-size:.78rem}
.team-position,.team-top-head,.team-top li{display:flex;align-items:center;justify-content:space-between;gap:12px}
.team-position{min-height:54px;padding:8px 2px;border-bottom:1px solid #e5ede8}
.team-position span,.team-position strong{display:block}
.team-position span,.team-totals dt{color:#587066;font-size:.73rem}
.team-position strong,.team-points dd,.team-top li strong{color:#086744;font-weight:800}
.team-totals{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px 10px;margin:0;padding:14px 2px;border-bottom:1px solid #e5ede8}
.team-totals>div{display:flex;flex-direction:column;justify-content:space-between;min-width:0;overflow-wrap:anywhere}
.team-totals dt{line-height:1.25}
.team-totals dd{margin:3px 0 0;font-size:1.14rem;font-weight:800;font-variant-numeric:tabular-nums}
.team-tournament-goals strong{color:#10252b;font-variant-numeric:tabular-nums}
.team-top{display:block;padding:10px 2px 5px}
.team-top-head{min-height:35px}
.team-top h2{margin:0;font-size:.84rem}
.team-top ol{margin:0;padding:0;list-style:none}
.team-top li{min-height:43px;border-top:1px solid #e5ede8}
.team-top li span{min-width:0;overflow-wrap:anywhere}
.team-top li strong{flex:none}
.team-stats .icon{flex:none;width:15px;height:15px;color:#688075}
@container team-stats (max-width:17rem){.team-totals{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
