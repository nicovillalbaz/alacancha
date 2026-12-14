<script setup lang="ts">
import { computed, ref } from 'vue';
import type { PublicMatchPlayer, PublicMatchStatus } from '@torneos/shared';
import type { PublicMatchEvent } from './public-reads.ts';
import type { PublicDisplayTeam } from './public-display.ts';
import Icon from './Icon.vue';
import PublicMatchTimeline from './PublicMatchTimeline.vue';
import PublicScoreGoals from './PublicScoreGoals.vue';
import PublicTeamLink from './PublicTeamLink.vue';
import SportEventMark from './SportEventMark.vue';
import SportTabs from './SportTabs.vue';
import TeamCrest from './TeamCrest.vue';

const props = defineProps<{
  home: PublicDisplayTeam;
  away: PublicDisplayTeam;
  title: string;
  organizationId?: string;
  publicDraw?: boolean;
  state?: PublicMatchStatus;
  score?: { home: number; away: number };
  metadata?: string;
  shootout?: string;
  events?: PublicMatchEvent[];
  players?: PublicMatchPlayer[];
  loading?: boolean;
  failed?: boolean;
}>();
const emit = defineEmits<{ back: []; openTeam: [entryId: string]; retry: [] }>();
const tab = ref('events');
const tabs = [
  { key: 'events', label: 'Eventos', icon: 'ball' },
  { key: 'players', label: 'Jugadores', icon: 'users' },
];
const teams = computed(() => (['home', 'away'] as const).map(side => ({
  side,
  name: props[side].name,
  players: props.players?.filter(player => player.side === side) ?? [],
})));
</script>

<template>
  <header class="match-details-top">
    <button type="button" aria-label="Volver a la vista anterior" @click="emit('back')"><Icon name="back" /></button>
    <h1>{{ title }}</h1>
  </header>
  <section class="match-details-scoreboard" aria-label="Marcador">
    <p class="match-details-state">{{ state==='official' ? 'Resultado oficial' : state==='live' ? 'En vivo' : state==='provisional' ? 'Provisional' : 'Partido' }}</p>
    <div class="match-details-score">
      <template v-for="(team,index) in [home,away]" :key="index">
        <b v-if="index===1" class="match-score-number"><template v-if="score">{{ score.home }}<span>:</span>{{ score.away }}</template><template v-else>—</template></b>
        <PublicTeamLink class="match-score-team" :name="team.name" :entry-id="team.entryId" @open="emit('openTeam',$event)">
          <TeamCrest size="lg" :name="team.name" :team-id="team.teamId ?? undefined" :organization-id="organizationId"
            :public-draw="publicDraw" :color="team.color ?? undefined" :has-shield="team.hasShield" />
          <strong>{{ team.name }}</strong>
        </PublicTeamLink>
      </template>
    </div>
    <p v-if="metadata" class="match-score-meta">{{ metadata }}</p>
    <p v-if="shootout" class="match-score-meta">Penales {{ shootout }}</p>
    <PublicScoreGoals v-if="events?.length" :events="events" :home-name="home.name" :away-name="away.name" />
  </section>
  <div class="public-match-details">
    <SportTabs v-model="tab" :tabs="tabs" id="public-match" />
    <div :id="`public-match-${tab}-panel`" role="tabpanel" :aria-labelledby="`public-match-${tab}-tab`">
      <p v-if="failed" class="match-details-status" role="alert">
        No se pudo cargar la ficha. <button class="text-action" type="button" @click="emit('retry')">Reintentar</button>
      </p>
      <p v-if="loading" class="match-details-status" role="status">Cargando ficha…</p>
      <template v-else-if="!failed || events || players">
        <PublicMatchTimeline v-if="tab==='events'" :events="events ?? []" :home-name="home.name" :away-name="away.name" />
        <p v-else-if="!players?.length" class="match-details-status">Aún no hay jugadores publicados para este partido.</p>
        <div v-else class="match-player-groups">
          <section v-for="team in teams" :key="team.side" class="match-player-team" :aria-label="team.name">
            <h2>{{ team.name }}</h2>
            <p v-if="!team.players.length" class="match-details-status">Aún no hay jugadores publicados para este equipo.</p>
            <ul v-else>
              <li v-for="(player,index) in team.players" :key="index">
                <span v-if="player.shirtNumber!==null" class="match-player-number" :aria-label="`Dorsal ${player.shirtNumber}`">{{ player.shirtNumber }}</span>
                <span v-else aria-hidden="true"></span>
                <strong>{{ player.name }}</strong>
                <span v-if="player.marks?.length" class="match-player-marks">
                  <span v-for="mark in player.marks" :key="`${mark.kind}:${mark.label}:${mark.color ?? ''}`"
                    role="img" :aria-label="mark.count>1 ? `${mark.label} (${mark.count})` : mark.label" :title="mark.label">
                    <SportEventMark :kind="mark.kind" :color="mark.color" aria-hidden="true" />
                    <span v-if="mark.count>1">{{ mark.count }}</span>
                  </span>
                </span>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.match-details-top{display:flex;align-items:center;gap:4px;max-width:880px;margin:0 auto;padding:0 8px}
.match-details-top button{display:grid;place-items:center;width:44px;height:44px;flex:none;border:0;background:transparent;color:#153b31;cursor:pointer}
.match-details-top h1{margin:0;color:#153b31;font-size:.88rem;overflow-wrap:anywhere}
.match-details-scoreboard{background:#102d29;color:#fff;padding:22px 16px 18px;text-align:center}
.match-details-state{margin:0 0 16px;color:#a5e0c1;font-size:.72rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase}
.match-details-score{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;max-width:760px;margin:auto}
.match-score-team{display:grid;place-items:center;align-self:stretch;align-content:start;gap:8px;line-height:1.25;overflow-wrap:anywhere}
.match-score-team strong{font-size:clamp(.76rem,2.8vw,1rem)}
.match-score-number{font-size:clamp(1.85rem,7vw,3.3rem);letter-spacing:-.04em;white-space:nowrap;font-variant-numeric:tabular-nums}
.match-score-number span{padding:0 .08em;color:#82d4a6}
.match-score-meta{margin:9px 0 0;color:#bce1cd;font-size:.72rem;overflow-wrap:anywhere}
.public-match-details{max-width:880px;margin:0 auto;padding:0 16px 16px;container-type:inline-size}
.match-details-status{padding:12px 0;color:#587066;font-size:.78rem}
.match-details-status button{min-height:44px}
.match-player-groups{display:grid;gap:16px;padding-top:8px}
.match-player-team{min-width:0}
.match-player-team h2{margin:10px 0 6px;color:#153b31;font-size:.86rem;overflow-wrap:anywhere}
.match-player-team ul{padding:0;margin:0;list-style:none}
.match-player-team li{display:grid;grid-template-columns:26px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:45px;border-top:1px solid #e5ede8;font-size:.78rem}
.match-player-team strong{padding-block:7px;overflow-wrap:anywhere;line-height:1.3}
.match-player-number{display:grid;place-items:center;min-height:24px;border-radius:5px;background:#e6efe9;color:#075d3f;font-weight:800}
.match-player-marks{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;max-width:6.5rem;padding-block:5px;color:#275740;font-variant-numeric:tabular-nums}
.match-player-marks>span{display:inline-flex;align-items:center;gap:2px}
@container (min-width:640px){.match-player-groups{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}}
</style>
