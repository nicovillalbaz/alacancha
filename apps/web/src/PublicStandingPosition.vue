<script setup lang="ts">
defineProps<{ position: number | null; qualified?: boolean; shared?: boolean; empty?: string }>();
</script>

<template>
  <span class="standing-position" :class="{qualified: qualified && position !== null}">
    {{ position ?? empty ?? '—' }}
    <span v-if="shared" class="standing-status"> (puesto compartido)</span>
    <span v-if="qualified && position !== null" class="standing-status"> en zona de clasificación</span>
  </span>
</template>

<style scoped>
.standing-position{display:inline-grid;place-items:center;justify-self:start;min-width:22px;min-height:23px;color:#406653;font-weight:850;font-variant-numeric:tabular-nums}
.standing-position.qualified{border-radius:4px;background:#d7f3e1;color:#07593c}
.standing-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
</style>
