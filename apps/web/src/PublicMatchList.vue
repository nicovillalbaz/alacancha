<script setup lang="ts">
import { computed } from 'vue';
import { announcedDate } from './announced-fixture.ts';
import type { PublicMatchListItem, PublicMatchSection } from './public-display.ts';
import Icon from './Icon.vue';
import PublicMatchRow from './PublicMatchRow.vue';

const props = defineProps<{ sections: PublicMatchSection[]; organizationId?: string; publicDraw?: boolean; teamLinks?: boolean }>();
const emit = defineEmits<{ open: [detail: PublicMatchListItem['detail']]; openTeam: [entryId: string]; chooseDay: [day: number] }>();
const sectionsWithDates = computed(() => props.sections.map(section => {
  const dates = new Set(section.matches.map(match => match.date));
  const commonDate = dates.size === 1 ? section.matches[0]?.date : null;
  return { ...section, dateLabel: commonDate ? announcedDate(commonDate) : section.dateLabel, showDates: !commonDate };
}));
</script>

<template>
  <section v-for="section in sectionsWithDates" :key="section.key" class="public-match-section">
    <h2 v-if="section.selectDay===undefined">{{ section.title }} <small v-if="section.dateLabel">{{ section.dateLabel }}</small></h2>
    <h2 v-else><button type="button" @click="emit('chooseDay',section.selectDay)">
      {{ section.title }} <small v-if="section.dateLabel">{{ section.dateLabel }}</small><Icon name="arrow" />
    </button></h2>
    <PublicMatchRow v-for="match in section.matches" :key="match.detail.id" :match="match" :organization-id="organizationId"
      :public-draw="publicDraw" :team-links="teamLinks" :show-date="section.showDates" @open="emit('open',match.detail)" @open-team="emit('openTeam',$event)" />
  </section>
</template>

<style scoped>
.public-match-section{padding:9px 0 12px}
.public-match-section+.public-match-section{margin-top:7px;border-top:4px solid #f1f5f3}
.public-match-section h2{margin:7px 0 5px;color:#153b31;font-size:.87rem;font-weight:820}
.public-match-section h2 small{margin-left:6px;color:#4d6b5e;font-size:.7rem;font-weight:650}
.public-match-section h2 button{display:flex;align-items:center;gap:4px;width:100%;min-height:44px;border:0;background:transparent;color:inherit;font:inherit;font-weight:inherit;text-align:left;cursor:pointer}
.public-match-section h2 button .icon{margin-left:auto;width:14px;height:14px}
</style>
