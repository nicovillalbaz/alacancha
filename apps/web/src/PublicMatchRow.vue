<script setup lang="ts">
import { computed } from 'vue';
import type { PublicMatchListItem } from './public-display.ts';
import { plainPublicClick, publicSectionHref } from './public-navigation.ts';
import { announcedDate } from './announced-fixture.ts';
import TeamCrest from './TeamCrest.vue';
import PublicTeamLink from './PublicTeamLink.vue';
import Icon from './Icon.vue';

const props = defineProps<{ match: PublicMatchListItem; organizationId?: string; publicDraw?: boolean; showDate?: boolean; teamLinks?: boolean }>();
const emit = defineEmits<{ open: []; openTeam: [entryId: string] }>();
const href = computed(() => publicSectionHref('partidos',props.match.detail));
const state = computed(() => props.match.status === 'official' ? 'Final' : props.match.status === 'provisional' ? 'Provisional'
  : props.match.status === 'live' ? 'En vivo' : props.match.time || (!props.match.date ? 'Fecha pendiente' : ''));
function activate(event: MouseEvent) {
  if (!plainPublicClick(event)) return;
  event.preventDefault();
  emit('open');
}
</script>

<template>
  <component :is="teamLinks?'div':'a'" :href="teamLinks?undefined:href" class="public-match-row" :class="{'is-final':match.status==='official','is-live':match.status==='live'}"
    :data-match-list-id="match.detail.id" @click="activate">
    <span class="match-row-meta">
      <strong v-if="state">{{ state }}</strong>
      <time v-if="showDate && match.date" :datetime="match.date">{{ announcedDate(match.date) }}</time>
      <small v-if="match.label">{{ match.label }}</small>
    </span>
    <template v-for="(team,index) in [match.home,match.away]" :key="index">
      <component v-if="index===1" :is="teamLinks?'a':'span'" :href="teamLinks?href:undefined"
        :aria-label="teamLinks?`Abrir partido: ${match.home.name} contra ${match.away.name}${match.score?`, ${match.score}`:''}`:undefined" class="match-row-score">
        <b>{{ match.score || 'vs' }}</b>
        <small v-if="match.shootout">Pen. {{ match.shootout }}</small>
      </component>
      <PublicTeamLink class="match-row-side" :class="{away:index===1}" :name="team.name" :entry-id="teamLinks?team.entryId:undefined" @open="emit('openTeam',$event)">
        <TeamCrest size="sm" :name="team.name" :team-id="team.teamId ?? undefined" :organization-id="organizationId"
          :public-draw="publicDraw" :color="team.color ?? undefined" :has-shield="team.hasShield" />
        <strong>{{ team.name }}</strong>
      </PublicTeamLink>
    </template>
    <Icon name="arrow" class="match-row-arrow" />
  </component>
</template>

<style scoped>
.public-match-row{display:grid;grid-template-columns:76px minmax(0,1fr) 60px minmax(0,1fr) 13px;gap:7px;align-items:center;min-height:74px;padding:8px 0;border-bottom:1px solid #e5ede8;color:#10252b;text-decoration:none;cursor:pointer}
.public-match-row:hover,.public-match-row:focus-visible{background:#f4f9f6}
.public-match-row:focus-visible{outline:3px solid #15a36c;outline-offset:-3px}
.match-row-meta{display:grid;gap:4px;color:#4c665d;font-size:.66rem}
.match-row-meta small,.match-row-meta time{font-size:.63rem;font-variant-numeric:tabular-nums}
.match-row-side{display:flex;align-items:center;gap:6px;min-width:0;font-size:.77rem;line-height:1.25}
.match-row-side strong{min-width:0;overflow-wrap:anywhere}
.match-row-side.away{flex-direction:row-reverse;text-align:right}
.match-row-score{display:grid;place-items:center;gap:2px;min-height:33px;padding:4px 2px;border-radius:6px;background:#e9f0ec;color:#173d34;font-size:.91rem;text-align:center;font-variant-numeric:tabular-nums;text-decoration:none}
a.match-row-score{min-height:44px}
.match-row-score small{font-size:.62rem}
.is-final .match-row-score{background:#102d29;color:#fff}
.is-live .match-row-meta strong{color:#08664a}
.match-row-arrow{width:13px;color:#719084}
@media(max-width:480px){
  .public-match-row{grid-template-columns:minmax(0,1fr) 50px minmax(0,1fr);row-gap:6px;min-height:76px}
  .match-row-meta{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:7px}
  .match-row-meta:empty{display:none}
  .match-row-side .team-crest{width:28px;height:28px}
  .match-row-arrow{display:none}
}
</style>
