<script setup lang="ts">
import { computed, ref, watchPostEffect } from 'vue';
import { announcedDate } from './announced-fixture.ts';
import { matchSectionForDate, type PublicMatchListItem, type PublicMatchSection } from './public-display.ts';
import { savedListScroll } from './match-list-navigation.ts';
import Icon from './Icon.vue';
import PublicMatchRow from './PublicMatchRow.vue';

const props = defineProps<{ sections: PublicMatchSection[]; organizationId?: string; publicDraw?: boolean; teamLinks?: boolean; scheduleKey?: string; timeZone?: string }>();
const emit = defineEmits<{ open: [detail: PublicMatchListItem['detail']]; openTeam: [entryId: string]; chooseDay: [day: number] }>();
const list = ref<HTMLElement | null>(null);
const sectionsWithDates = computed(() => props.sections.map(section => {
  const dates = new Set(section.matches.map(match => match.date));
  const commonDate = dates.size === 1 ? section.matches[0]?.date : null;
  return { ...section, dateLabel: commonDate ? announcedDate(commonDate) : section.dateLabel, showDates: !commonDate };
}));

let positionedSchedule: string | undefined;
watchPostEffect(onCleanup => {
  const schedule = props.scheduleKey;
  const container = list.value;
  if (!schedule || schedule === positionedSchedule || !container || !props.sections.length) return;

  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: props.timeZone ?? 'America/Asuncion', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const key = matchSectionForDate(props.sections, today);
  const frame = requestAnimationFrame(() => {
    positionedSchedule = schedule;
    if (key === undefined || key === props.sections[0]?.key || savedListScroll()) return;
    const section = container.querySelector<HTMLElement>(`[data-match-section="${CSS.escape(String(key))}"]`);
    if (!section) return;
    const tabs = container.closest('.public-tournament')?.querySelector('.public-section-tabs');
    const top = window.scrollY + section.getBoundingClientRect().top - (tabs?.getBoundingClientRect().height ?? 0);
    window.scrollTo({ top, behavior: 'instant' });
  });
  onCleanup(() => cancelAnimationFrame(frame));
});
</script>

<template>
  <div ref="list">
    <section v-for="section in sectionsWithDates" :key="section.key" :data-match-section="section.key" class="public-match-section">
      <h2 v-if="section.selectDay===undefined">{{ section.title }} <small v-if="section.dateLabel">{{ section.dateLabel }}</small></h2>
      <h2 v-else><button type="button" @click="emit('chooseDay',section.selectDay)">
        {{ section.title }} <small v-if="section.dateLabel">{{ section.dateLabel }}</small><Icon name="arrow" />
      </button></h2>
      <PublicMatchRow v-for="match in section.matches" :key="match.detail.id" :match="match" :organization-id="organizationId"
        :public-draw="publicDraw" :team-links="teamLinks" :show-date="section.showDates" @open="emit('open',match.detail)" @open-team="emit('openTeam',$event)" />
    </section>
  </div>
</template>

<style scoped>
.public-match-section{padding:9px 0 12px}
.public-match-section+.public-match-section{margin-top:7px;border-top:4px solid #f1f5f3}
.public-match-section h2{margin:7px 0 5px;color:#153b31;font-size:.87rem;font-weight:820}
.public-match-section h2 small{margin-left:6px;color:#4d6b5e;font-size:.7rem;font-weight:650}
.public-match-section h2 button{display:flex;align-items:center;gap:4px;width:100%;min-height:44px;border:0;background:transparent;color:inherit;font:inherit;font-weight:inherit;text-align:left;cursor:pointer}
.public-match-section h2 button .icon{margin-left:auto;width:14px;height:14px}
</style>
