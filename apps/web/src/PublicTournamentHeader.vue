<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import Icon from './Icon.vue';
import PublicImage from './PublicImage.vue';

type Tournament = { id: string; name: string; organizationName?: string; emblem?: string };
const props = defineProps<{
  organizationName?: string; organizationLogo?: string; title?: string; emblem?: string;
  selectedId?: string; tournaments: Tournament[]; loading?: boolean;
}>();
const expanded = defineModel<boolean>('expanded', { required:true });
const emit = defineEmits<{ back: []; select: [id: string] }>();
const query = ref('');
const search = ref<HTMLInputElement|null>(null);
const trigger = ref<HTMLButtonElement|null>(null);
const folded = (value:string) => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es');
const items = computed(() => {
  const term=folded(query.value.trim());
  return term ? props.tournaments.filter(tournament=>folded(tournament.name).includes(term)) : props.tournaments;
});
watch(expanded,value=>{ if(!value)query.value=''; });
async function toggle(){
  expanded.value=!expanded.value;
  if(expanded.value){await nextTick();search.value?.focus();}
}
function close(){expanded.value=false;trigger.value?.focus();}
</script>

<template>
  <header class="tournament-header">
    <div class="tournament-label">
      <button class="tournament-back" type="button" aria-label="Volver a organizaciones" @click="emit('back')"><Icon name="back" /></button>
      <PublicImage v-if="organizationLogo" class="tournament-org-logo" :src="organizationLogo" />
      <span>{{ organizationName || 'Torneos' }}</span>
    </div>
    <h1 class="tournament-title">
      <button ref="trigger" type="button" class="tournament-trigger" :aria-expanded="expanded" aria-controls="public-tournament-list" @click="toggle">
        <PublicImage v-if="emblem" class="tournament-logo" :src="emblem" /><Icon v-else name="trophy" />
        <strong>{{ title || 'Elegí un torneo' }}</strong><Icon name="chevron" class="tournament-chevron" :class="{expanded}" />
      </button>
    </h1>
  </header>
  <nav v-show="expanded" id="public-tournament-list" class="tournament-list" aria-label="Torneos" @keydown.esc="close">
    <label v-if="tournaments.length>1" class="tournament-search">
      <Icon name="search" /><input ref="search" v-model="query" type="search" placeholder="Buscar torneo" aria-label="Buscar torneo" autocomplete="off">
    </label>
    <button v-for="item in items" :key="item.id" type="button" :aria-current="selectedId===item.id?'page':undefined" @click="emit('select',item.id)">
      <PublicImage v-if="item.emblem" class="tournament-logo" :src="item.emblem" loading="lazy" /><Icon v-else name="trophy" />
      <span><strong>{{ item.name }}</strong><small v-if="item.organizationName">{{ item.organizationName }}</small></span>
      <Icon :name="selectedId===item.id?'check':'arrow'" />
    </button>
    <p v-if="!loading&&!items.length">{{ query ? 'Sin resultados.' : 'Aún no hay torneos publicados.' }}</p>
  </nav>
</template>

<style scoped>
.tournament-header{padding:4px 16px 10px;background:#10252b;color:#fff}
.tournament-label{display:flex;gap:7px;align-items:center;color:#a5ddbd;font-size:.65rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.tournament-label span{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.tournament-back,.tournament-trigger{border:0;background:transparent;color:#fff;cursor:pointer}
.tournament-back{display:grid;place-items:center;width:44px;height:44px;margin-left:-12px;padding:0;flex:none}
.tournament-title{margin:0;font:inherit}
.tournament-trigger{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0;text-align:left;font:inherit}
.tournament-trigger strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:1rem}
.tournament-header .icon{width:17px;height:17px;flex:none}
.tournament-chevron.expanded{transform:rotate(180deg)}
.tournament-org-logo,.tournament-logo{flex:none;object-fit:contain;background:#fff}
.tournament-org-logo{width:18px;height:18px;border-radius:50%}
.tournament-logo{width:28px;height:28px;border-radius:4px}
.tournament-list{max-width:880px;margin:auto;padding:8px 16px 12px}
.tournament-list>button{display:flex;align-items:center;gap:8px;width:100%;min-height:52px;border:0;border-bottom:1px solid #e5ede8;background:#fff;color:#10252b;text-align:left;font:inherit;font-size:.79rem;cursor:pointer}
.tournament-list button>span{flex:1;min-width:0;overflow-wrap:anywhere}
.tournament-list button small{display:block;margin-top:3px;color:#587066;font-size:.7rem}
.tournament-list .icon{width:15px;height:15px;flex:none}
.tournament-search{display:flex;align-items:center;gap:8px;padding:0 10px;border:1px solid #d7e4dd;border-radius:7px;color:#4d6b5e}
.tournament-search input{flex:1;min-width:0;min-height:44px;border:0;background:transparent;color:#10252b;font:inherit}
.tournament-list p{font-size:.78rem;color:#587066}
</style>
