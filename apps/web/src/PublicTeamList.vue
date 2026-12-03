<script setup lang="ts">
import type { PublicTeamListItem } from './public-display.ts';
import Icon from './Icon.vue';
import PublicTeamLink from './PublicTeamLink.vue';
import TeamCrest from './TeamCrest.vue';

defineProps<{ items: PublicTeamListItem[]; organizationId?: string; publicDraw?: boolean }>();
const emit = defineEmits<{ openTeam: [entryId: string] }>();
</script>

<template>
  <ul class="team-list">
    <li v-for="item in items" :key="item.key">
      <PublicTeamLink :name="item.team.name" :entry-id="item.team.entryId" content-label class="team-list-row"
        :data-match-list-id="item.team.entryId || undefined" @open="emit('openTeam',$event)">
        <span v-if="item.rank!=null" class="team-list-rank">{{ item.rank }}</span>
        <TeamCrest size="sm" :name="item.team.name" :team-id="item.team.teamId ?? undefined" :organization-id="organizationId"
          :public-draw="publicDraw" :color="item.team.color ?? undefined" :has-shield="item.team.hasShield" />
        <span class="team-list-name"><strong>{{ item.label || item.team.name }}</strong><small v-if="item.summary">{{ item.summary }}</small></span>
        <b v-if="item.total!=null" class="team-list-total">{{ item.total }}</b>
        <Icon v-else-if="item.team.entryId" name="arrow" class="team-list-arrow" />
      </PublicTeamLink>
    </li>
  </ul>
</template>

<style scoped>
.team-list{margin:0;padding:0;list-style:none}
.team-list li{border-bottom:1px solid #e5ede8}
.team-list-row{display:flex;gap:8px;align-items:center;min-height:51px;padding:6px 0;font-size:.79rem;line-height:1.25}
.team-list-row:is(a):hover,.team-list-row:is(a):focus-visible{background:#f4f9f6}
.team-list-rank{width:22px;flex:none;text-align:center;color:#406653;font-size:.72rem;font-weight:800}
.team-list-name{min-width:0;flex:1;overflow-wrap:anywhere}
.team-list-name small{display:block;margin-top:3px;color:#4d6b5e;font-size:.69rem}
.team-list-total{flex:none;margin-left:auto;font-variant-numeric:tabular-nums}
.team-list-arrow{flex:none;width:14px;color:#719084}
</style>
