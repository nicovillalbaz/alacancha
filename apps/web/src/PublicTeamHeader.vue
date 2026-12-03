<script setup lang="ts">
import type { PublicDisplayTeam } from './public-display.ts';
import Icon from './Icon.vue';
import TeamCrest from './TeamCrest.vue';

defineProps<{ team: PublicDisplayTeam; organizationId?: string; publicDraw?: boolean }>();
const emit = defineEmits<{ back: [] }>();
</script>

<template>
  <header class="team-details-header">
    <button type="button" aria-label="Volver a la vista anterior" @click="emit('back')"><Icon name="back" /></button>
    <div>
      <TeamCrest size="lg" :name="team.name" :team-id="team.teamId ?? undefined" :organization-id="organizationId"
        :public-draw="publicDraw" :color="team.color ?? undefined" :has-shield="team.hasShield" />
      <h1>{{ team.name }}</h1>
    </div>
  </header>
</template>

<style scoped>
.team-details-header{background:#10252b;color:#fff;padding:0 16px 22px}
.team-details-header button{display:grid;place-items:center;width:44px;height:44px;margin-left:-8px;padding:0;border:0;background:transparent;color:#fff;cursor:pointer}
.team-details-header div{display:grid;place-items:center;gap:8px;max-width:880px;margin:auto;text-align:center}
h1{margin:0;font-size:1rem;overflow-wrap:anywhere}
</style>
