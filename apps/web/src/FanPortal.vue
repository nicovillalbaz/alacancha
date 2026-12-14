<script setup lang="ts">
import { announcedDate, playoffDatesBySize, resolveAnnouncedPair, type AnnouncedFixture } from './announced-fixture.ts';
import {computed,defineAsyncComponent,nextTick,onMounted,onUnmounted,ref,watch} from 'vue';
import {knockoutRoundName,type PlannedRound} from '@torneos/shared/competition';
import PublicTournamentHeader from './PublicTournamentHeader.vue';
import PublicTeamHeader from './PublicTeamHeader.vue';
import SportTabs from './SportTabs.vue';
import PublicTeamTabs from './PublicTeamTabs.vue';
import PublicMatchList from './PublicMatchList.vue';
import PublicStandingsTable from './PublicStandingsTable.vue';
import PublicTeamList from './PublicTeamList.vue';
import {closePublicDetail,pushPublicNavigation,readPublicNavigation,publicSectionHref,type TeamMatch} from './public-navigation.ts';
import {trackPublicListScroll} from './match-list-navigation.ts';
import {recordFanView} from './public-visits.ts';
import {lazyScreen} from './lazy-screen.ts';
import {createPublicReads,PUBLIC_SCORER_LIMIT,type PublicFixtureDay,type PublicFixtureMatchDetail,type PublicFixtureMatchSummary,type PublicPortalTournament} from './public-reads.ts';
import './public-tournament.css';
import {placesQualify,publicTeamRecord,type PublicDisplayTeam,type PublicMatchListItem,type PublicMatchSection,type PublicStandingRow,type PublicStandingTotals,type PublicTeamListItem} from './public-display.ts';

const BracketView=defineAsyncComponent(()=>import('./BracketView.vue'));
const PublicMatchDetails=lazyScreen(()=>import('./PublicMatchDetails.vue'));
const PublicTeamRoster=lazyScreen(()=>import('./PublicTeamRoster.vue'));
const PublicTeamStats=lazyScreen(()=>import('./PublicTeamStats.vue'));
const PublicTeamMatches=lazyScreen(()=>import('./PublicTeamMatches.vue'));
type FanMatch=PublicFixtureMatchSummary;
type FanDay=PublicFixtureDay;
type FanTeam={id:string;entry_id:string;name:string;color:string;has_shield:boolean;category_id:string};
type FanBracket={phase_id:string;category_id:string;repechage?:boolean;slots:Array<{stage:number;slot:number;home:string;away:string;twoLegs?:boolean;homeScore?:number|null;awayScore?:number|null;scoreLabel?:string|null;winnerSide?:'home'|'away'|null;resolution?:'aggregate'|'match_points_penalties'|'match_points_third';matchId?:string|null;matchIds?:{first:string|null;second:string|null;third:string|null};legs?:Array<{label:string;home:number;away:number;matchId?:string|null}>;shootout?:{home:number;away:number}|null}>};
type FanStats={available:boolean;phaseMode?:string|null;tables?:Array<{groupNo:number|null;rows:Array<PublicStandingTotals&{position:number;unresolved:boolean;entryId:string;teamName:string}>}>;scorers?:Array<{name:string;entryId?:string;teamName:string;goals:number}>;defense?:Array<{entryId:string;teamName:string;played:number;goalsFor:number;goalsAgainst:number}>;rosters?:Array<{entryId:string;players:Array<{name:string;goals:number;yellowCards:number;redCards:number}>}>};
type CatalogItem={id:string;name:string;organization_id:string;organization_name:string};
type FanTournament=PublicPortalTournament;
const props=defineProps<{catalog:CatalogItem[];organization:{id:string;name:string;logo_id?:string|null}|null;selectedTournamentId:string;tournaments:FanTournament[];fixture:FanDay[];announcedFixtures:Record<string,AnnouncedFixture>;teams:FanTeam[];resultsRevision:number;loading:boolean;error:string}>();
const emit=defineEmits<{navigate:[path:string]}>();
const tabToView:Record<string,string>={matches:'partidos',announced:'fixture',standings:'clasificacion',scorers:'goleadores',defense:'valla',teams:'equipos'};
const viewToTab=Object.fromEntries(Object.entries(tabToView).map(([key,value])=>[value,key]));
let restoringNavigation=false,restoreEpoch=0;
onMounted(()=>{document.documentElement.classList.add('fan-scroll');restorePublicLocation();window.addEventListener('popstate',restorePublicLocation);});
onUnmounted(()=>{document.documentElement.classList.remove('fan-scroll');window.removeEventListener('popstate',restorePublicLocation);});
const tab=ref(viewToTab[readPublicNavigation(location.search).view]||'matches'),matchesView=ref<'days'|'bracket'>('days'),standingsView=ref<'league'|'bracket'>('league'),categoryId=ref(''),announcedRound=ref(1),announcedView=ref<'rounds'|'finals'>('rounds'),selectedMatch=ref<FanMatch|null>(null),selectedAnnouncedMatch=ref<{ordinal:number;homeEntryId:string;awayEntryId:string}|null>(null),selectedTeam=ref<FanTeam|null>(null),selectorOpen=ref(!props.selectedTournamentId);
const teamTab=ref('players');
const currentTournament=computed(()=>props.tournaments.find(item=>item.id===props.selectedTournamentId)||null);
const categories=computed(()=>props.tournaments.filter(item=>item.id===props.selectedTournamentId));
const category=computed(()=>categories.value.find(item=>item.category_id===categoryId.value)||categories.value[0]||null);
const currentCategoryId=computed(()=>category.value?.category_id||'');
const announced=computed(()=>props.announcedFixtures[currentCategoryId.value]);
const usesJornadas=computed(()=>!!category.value?.has_announced_fixture || !!announced.value);
const selectedAnnouncedDate=computed(()=>announced.value?.rounds.find(round=>round.ordinal===selectedAnnouncedMatch.value?.ordinal)?.date);
const announcedMode=computed(()=>!!announced.value&&!props.fixture.some(day=>day.matches.some(match=>match.category_id===currentCategoryId.value)));
const announcedStandings=computed(()=>[...(announced.value?.teams||[])].sort((a,b)=>a.name.localeCompare(b.name,'es')));
const announcedFinals=computed<PlannedRound[]>(()=>{
  const rounds:PlannedRound[]=[];
  const qualifiers=announced.value?.qualificationCount||0;
  for(let size=qualifiers;size>=2;size/=2){
    const pairing=size===2?'positions':size===4?announced.value?.semifinalPairing==='in_person_draw'?'draw':'positions':size===qualifiers&&announced.value?.quarterPairing==='in_person_draw'?'draw':'positions';
    const previous=rounds.length;
    rounds.push({size,name:knockoutRoundName(size),pairing,legs:1,ties:Array.from({length:size/2},(_,index)=>({slot:index+1,
      home:previous&&pairing!=='draw'?`Ganador de llave ${previous}.${index*2+1}`:'Por definir',
      away:previous&&pairing!=='draw'?`Ganador de llave ${previous}.${index*2+2}`:'Por definir'}))});
  }
  return rounds;
});
const menuItems=computed(()=>props.catalog.filter(item=>!props.organization||item.organization_id===props.organization.id));
const emblemUrl=(organizationId:string,tournamentId:string)=>'/api/v1/public/organizations/'+organizationId+'/tournaments/'+tournamentId+'/emblem';
const tournamentMenu=computed(()=>menuItems.value.map(item=>({
  id:item.id,name:item.name,organizationName:props.organization?undefined:item.organization_name,
  emblem:props.tournaments.some(tournament=>tournament.id===item.id&&tournament.has_emblem)?emblemUrl(item.organization_id,item.id):undefined,
})));
const tabs=computed(()=>[
  ...(announced.value?[{key:'matches',label:'Partidos',icon:'ball'},{key:'announced',label:'Fixture',icon:'calendar'},{key:'standings',label:'Clasificación',icon:'chart'},{key:'scorers',label:'Goleadores',icon:'trophy'},{key:'defense',label:'Valla menos vencida',icon:'shield'}]:[]),
  ...(currentTournament.value?.presentation_only||announced.value?[]:[
  {key:'matches',label:'Partidos',icon:'ball'},
  ...(category.value?.rules?.initialPhase?.mode==='knockout'?[]:[{key:'standings',label:'Clasificación',icon:'chart'}]),
  {key:'scorers',label:'Goleadores',icon:'trophy'},
  {key:'defense',label:'Valla menos vencida',icon:'shield'},
  ]),
  {key:'teams',label:'Equipos',icon:'users'},
]);
const readPublic = createPublicReads();
const matchDetail = ref<PublicFixtureMatchDetail|null>(null);
const matchLoading = ref(false), matchError = ref(false), matchRetry = ref(0);
watch([() => props.organization?.id, () => selectedMatch.value?.id, () => props.resultsRevision, () => selectedMatch.value?.result?.revision, matchRetry],
  async ([org,id,revision,liveRevision,attempt], previous, onCleanup) => {
    if (org!==previous?.[0] || id!==previous?.[1]) matchDetail.value = null;
    matchError.value = false;
    matchLoading.value = !!org && !!id;
    if (!org || !id) return;
    let active = true;
    onCleanup(() => { active = false; });
    try {
      const days = await readPublic<{matches:PublicFixtureMatchDetail[]}[]>(`/organizations/${org}/fixture?partido=${id}`, `${revision}:${liveRevision??''}:${attempt}`);
      if (active) {
        matchDetail.value = days[0]?.matches.find(match=>match.id===id) || null;
        matchError.value = !matchDetail.value;
      }
    } catch {
      if (active) matchError.value = true;
    } finally {
      if (active) matchLoading.value = false;
    }
  });
const stats = ref<FanStats|null>(null), statsLoading = ref(false), statsError = ref(false);
const visibleScorers = computed(() => stats.value?.scorers?.slice(0,PUBLIC_SCORER_LIMIT) || []);
const usesStats = computed(() => selectedTeam.value ? teamTab.value==='statistics' : !selectedMatch.value && !selectedAnnouncedMatch.value && ['standings','scorers','defense'].includes(tab.value));
const statsRetry = ref(0);
let shownStats = '', statsScope = '';
watch(() => [props.organization?.id, currentCategoryId.value, props.resultsRevision, usesStats.value, props.loading, category.value?.presentation_only, statsRetry.value] as const,
  async ([org, id, revision, needed, loading, preview, attempt], _previous, onCleanup) => {
    const key = `${org}:${id}:${revision}:${attempt}`;
    const scope = `${org}:${id}`;
    if (statsScope !== scope) { stats.value = null; statsScope = scope; }
    statsError.value = false;
    statsLoading.value = !!(org && id && needed && !loading && !preview && (!stats.value || shownStats !== key));
    if (!org || !statsLoading.value) return;
    let current = true;
    onCleanup(() => { current = false; });
    try {
      const data = await readPublic<FanStats>(`/organizations/${org}/categories/${id}/statistics`, `${revision}:${attempt}`);
      if (current) {
        stats.value = data;
        shownStats = key;
      }
    } catch {
      if (current) statsError.value = true;
    } finally {
      if (current) statsLoading.value = false;
    }
  }, { immediate: true });
const days=computed(()=>props.fixture.map(day=>({...day,matches:day.matches.filter(match=>match.category_id===currentCategoryId.value)})).filter(day=>day.matches.length));
function pairKey(ordinal:number,home:string,away:string){return `${ordinal}:${[home,away].sort().join(':')}`;}
const publishedAnnouncedMatches=computed(()=>{
  return new Map(days.value.flatMap(day=>day.matches.map(match=>[
    pairKey(day.ordinal,match.home_team_id,match.away_team_id),match,
  ] as const)));
});
function publishedPair(ordinal:number,pair:{homeEntryId:string;awayEntryId:string}){
  const home=announcedTeamsByEntry.value.get(pair.homeEntryId)?.team_id;
  const away=announcedTeamsByEntry.value.get(pair.awayEntryId)?.team_id;
  return home&&away?publishedAnnouncedMatches.value.get(pairKey(ordinal,home,away)):undefined;
}
const pendingAnnouncedRounds=computed(()=>announced.value?.rounds.map(round=>({...round,matches:round.matches.filter(pair=>!publishedPair(round.ordinal,pair))})).filter(round=>round.matches.length)||[]);
function openAnnouncedMatch(ordinal:number,pair:{homeEntryId:string;awayEntryId:string}){
  const published=publishedPair(ordinal,pair);
  if(published){openMatch(published);return;}
  selectedTeam.value=null;
  selectedMatch.value=null;
  selectedAnnouncedMatch.value={ordinal,...pair};
  if(!restoringNavigation)pushPublicNavigation('partidos',{kind:'cruce',id:`${ordinal}.${pair.homeEntryId}`});
}
const bracketRows=ref<FanBracket[]>([]);
const bracketLoading=ref(false),bracketFailed=ref(false),bracketRetry=ref(0);
const bracket=computed(()=>bracketRows.value.find(item=>item.category_id===currentCategoryId.value));
const canOpenBracket=computed(()=>!!category.value?.has_public_bracket||!!bracket.value||category.value?.rules?.initialPhase?.mode==='knockout');
const leagueBracket=computed(()=>category.value?.rules?.initialPhase?.mode==='league'&&canOpenBracket.value);
const needsBracket=computed(()=>!selectorOpen.value&&!selectedMatch.value&&!selectedAnnouncedMatch.value&&!selectedTeam.value&&(
  (tab.value==='announced'&&announcedView.value==='finals')||
  (tab.value==='matches'&&matchesView.value==='bracket')||
  (tab.value==='standings'&&standingsView.value==='bracket')
));
watch(() => [props.organization?.id,currentTournament.value?.id,props.resultsRevision,needsBracket.value,bracketRetry.value] as const,
  async ([org,tournament,revision,needed,attempt],previous,onCleanup)=>{
    if(org!==previous?.[0]||tournament!==previous?.[1])bracketRows.value=[];
    bracketLoading.value=!!(org&&tournament&&needed);
    bracketFailed.value=false;
    if(!org||!tournament||!needed)return;
    let current=true;
    onCleanup(()=>{current=false;});
    try {
      const rows=await readPublic<FanBracket[]>(`/organizations/${org}/brackets?torneo=${tournament}`,`${revision}:${attempt}`);
      if(current)bracketRows.value=rows;
    } catch {
      if(current)bracketFailed.value=true;
    } finally {
      if(current)bracketLoading.value=false;
    }
  },{immediate:true});
const bracketRounds=computed<PlannedRound[]>(()=>[...new Set((bracket.value?.slots||[]).map(slot=>slot.stage))].map(stage=>{const ties=(bracket.value?.slots||[]).filter(slot=>slot.stage===stage).sort((a,b)=>a.slot-b.slot);const size=ties.length*2;return {size,name:stage===1&&bracket.value?.repechage?'Repechaje':knockoutRoundName(size),pairing:'positions' as const,legs:ties.some(tie=>tie.twoLegs)?2 as const:1 as const,ties};}));
const categoryTeams=computed(()=>props.teams.filter(team=>team.category_id===currentCategoryId.value));
const defense=computed(()=>(stats.value?.defense||[]).filter(row=>row.played>0).sort((a,b)=>a.goalsAgainst-b.goalsAgainst||a.teamName.localeCompare(b.teamName,'es')));

watch(()=>props.selectedTournamentId,id=>{restoringNavigation=true;matchesView.value='days';standingsView.value='league';categoryId.value='';announcedRound.value=1;announcedView.value='rounds';selectedMatch.value=null;selectedAnnouncedMatch.value=null;selectedTeam.value=null;selectorOpen.value=!id;restorePublicLocation();});
watch([currentTournament,announcedMode],([item,hasPlan])=>{if(!tabs.value.some(entry=>entry.key===tab.value))tab.value=hasPlan?'matches':item?.presentation_only?'teams':'matches';},{immediate:true});
watch(currentCategoryId,()=>{selectedMatch.value=null;selectedAnnouncedMatch.value=null;selectedTeam.value=null;standingsView.value='league';announcedRound.value=1;announcedView.value='rounds';if(!tabs.value.some(item=>item.key===tab.value))tab.value=currentTournament.value?.presentation_only?(announcedMode.value?'matches':'teams'):'matches';});
watch(()=>props.fixture,days=>{
  if(selectedAnnouncedMatch.value){
    const published=publishedPair(selectedAnnouncedMatch.value.ordinal,selectedAnnouncedMatch.value);
    if(published){
      selectedAnnouncedMatch.value=null;
      selectedMatch.value=published;
      pushPublicNavigation('partidos',{kind:'partido',id:published.id},true);
    }
    return;
  }
  if(!selectedMatch.value)return;
  const latest=days.flatMap(day=>day.matches).find(item=>item.id===selectedMatch.value?.id);
  if(latest)selectedMatch.value=latest;
  else if(!props.loading){selectedMatch.value=null;pushPublicNavigation(tabToView[tab.value]||'partidos',null,true);}
});
trackPublicListScroll(() => selectedMatch.value?.id || (selectedAnnouncedMatch.value && announcedMatchId(selectedAnnouncedMatch.value.ordinal,selectedAnnouncedMatch.value.homeEntryId)) || selectedTeam.value?.entry_id || '');
function chooseTournament(id:string){
  const item=menuItems.value.find(tournament=>tournament.id===id);
  if(!item)return;
  selectorOpen.value=false;
  if(id!==props.selectedTournamentId)emit('navigate','publico/'+item.organization_id+'/'+id);
}
const teamsById=computed(()=>new Map(categoryTeams.value.map(item=>[item.id,item])));
function team(id:string){return teamsById.value.get(id);}
const teamsByEntry=computed(()=>new Map(categoryTeams.value.map(item=>[item.entry_id,item])));
function teamMention(entryId:string|undefined){return entryId?teamsByEntry.value.get(entryId):undefined;}
const teamTopScorers=computed(()=>(stats.value?.scorers||[]).filter(row=>row.entryId===selectedTeam.value?.entry_id).slice(0,3));
const teamStanding=computed(()=>{
  const entryId=selectedTeam.value?.entry_id;
  if(!entryId)return;
  for(const table of stats.value?.tables||[]){
    const row=table.rows.find(item=>item.entryId===entryId);
    if(row)return {row,groupNo:table.groupNo,hasResults:table.rows.some(item=>item.played>0)};
  }
});
const teamPosition=computed(()=>{
  const standing=teamStanding.value;
  if(!standing?.hasResults||!tabs.value.some(item=>item.key==='standings'))return;
  const {row,groupNo}=standing;
  const place=`${row.position}.º${row.unresolved?' (empate)':''}`;
  return groupNo===null?place:`${place} · Grupo ${groupNo}`;
});
const teamRecord=computed(()=>{
  if(!selectedTeam.value)return;
  const results=days.value.flatMap(day=>day.matches.flatMap(match=>match.result?.status==='official'?[{
    homeId:match.home_team_id,awayId:match.away_team_id,homeGoals:match.result.score.home,awayGoals:match.result.score.away,
  }]:[]));
  return publicTeamRecord(selectedTeam.value.id,results);
});
const teamTotals=computed(()=>teamStanding.value?.row??(announcedMode.value?startingTotals:teamRecord.value));
const teamGoals=computed(()=>stats.value?.defense?.find(row=>row.entryId===selectedTeam.value?.entry_id)??teamRecord.value);
const standingsHref=computed(()=>tabs.value.some(item=>item.key==='standings')?publicSectionHref('clasificacion'):undefined);
function openStatsSection(section:'clasificacion'|'goleadores'){
  const target=viewToTab[section];
  if(!tabs.value.some(item=>item.key===target))return;
  if(section==='clasificacion')standingsView.value='league';
  pushPublicNavigation(section,null,false,()=>{
    restorePublicLocation();
    void nextTick(()=>window.scrollTo(0,0));
  });
}
function roundTitle(ordinal:number){return `${usesJornadas.value?'Jornada':'Fecha'} ${ordinal}`;}
function dayTitle(day:FanDay){const names=[...new Set(day.matches.map(match=>match.bracket_round))];if(names.length===1&&names[0]){const legs=[...new Set(day.matches.map(match=>match.tie_leg))];return legs.length===1&&legs[0]?`${names[0]} · ${legs[0]}`:names[0];}return names.length>1&&names.every(Boolean)?'Eliminación':roundTitle(day.ordinal);}
function matchTitle(match:FanMatch){const day=days.value.find(item=>item.matches.some(entry=>entry.id===match.id));return [match.bracket_round||(day?roundTitle(day.ordinal):'Partido'),match.tie_leg].filter(Boolean).join(' · ');}
function displayTeam(item:FanTeam|undefined,name=item?.name||'Por definir',teamId=item?.id):PublicDisplayTeam {
  return {name,teamId,entryId:item?.entry_id,color:item?.color,hasShield:item?.has_shield};
}
const announcedTeamsByEntry = computed(()=>new Map(announced.value?.teams.map(item=>[item.entry_id,item])));
function plannedTeam(entryId:string):PublicDisplayTeam {
  const item=announcedTeamsByEntry.value.get(entryId);
  return item ? {name:item.name,entryId,teamId:item.team_id,color:item.color,hasShield:item.has_shield} : displayTeam(teamsByEntry.value.get(entryId));
}
function announcedMatchId(ordinal:number,homeEntryId:string){return `${ordinal}.${homeEntryId}`;}
function officialMatchItem(match:FanMatch):PublicMatchListItem {
  const score=match.result?.score;
  const shootout=match.result?.shootout;
  return {
    detail:{kind:'partido',id:match.id},
    home:displayTeam(team(match.home_team_id),match.home_name,match.home_team_id),
    away:displayTeam(team(match.away_team_id),match.away_name,match.away_team_id),
    date:match.match_date,time:match.match_time,label:match.tie_leg,
    score:score?`${score.home} : ${score.away}`:undefined, status:match.result?.status,
    shootout:shootout&&(shootout.home||shootout.away)?`${shootout.home} : ${shootout.away}`:undefined,
  };
}
const matchSections=computed<PublicMatchSection[]>(()=>{
  const roundsByOrdinal=new Map((announced.value?.rounds||[]).map(round=>[round.ordinal,round]));
  // Keep the published fixture's match order within each scheduled round, even when played over two dates.
  const plannedSections=(announced.value?.rounds||[]).map(round=>{
    const confirmed=new Set<string>();
    const merged=round.matches.map(pair=>{
      const published=publishedPair(round.ordinal,pair);
      if(published){confirmed.add(published.id);return officialMatchItem(published);}
      return {
        detail:{kind:'cruce' as const,id:announcedMatchId(round.ordinal,pair.homeEntryId)},
        home:plannedTeam(pair.homeEntryId),away:plannedTeam(pair.awayEntryId),date:round.date,
      };
    });
    const additional=days.value.filter(day=>day.ordinal===round.ordinal).flatMap(day=>day.matches)
      .filter(match=>!confirmed.has(match.id)).map(officialMatchItem);
    return {key:`round-${round.ordinal}`,ordinal:round.ordinal,title:roundTitle(round.ordinal),matches:[...merged,...additional]};
  });
  const separate=days.value.filter(day=>!roundsByOrdinal.has(day.ordinal)).map(day=>({
    key:day.id,ordinal:day.ordinal,title:dayTitle(day),matches:day.matches.map(officialMatchItem),
  }));
  return [...plannedSections,...separate].sort((a,b)=>a.ordinal-b.ordinal);
});
const selectedMatchView=computed(()=>{
  const match=selectedMatch.value;
  if(match){
    const fromDetail=matchDetail.value?.id===match.id?matchDetail.value.result:null;
    const detailIsNewer=(fromDetail?.revision??-1)>(match.result?.revision??-1);
    const result=fromDetail?.status==='official'||(detailIsNewer&&match.result?.status!=='official')?fromDetail:match.result??fromDetail;
    const item=officialMatchItem({...match,result});
    return {...item,title:matchTitle(match),score:result?.score,
      metadata:[match.match_date?announcedDate(match.match_date):'Fecha pendiente',match.match_time,matchDetail.value?.venue_name].filter(Boolean).join(' · ')};
  }
  const announcedMatch=selectedAnnouncedMatch.value;
  if(announcedMatch){
    return {
      home:plannedTeam(announcedMatch.homeEntryId),away:plannedTeam(announcedMatch.awayEntryId),
      title:roundTitle(announcedMatch.ordinal),score:undefined,shootout:undefined,status:undefined,
      metadata:selectedAnnouncedDate.value?announcedDate(selectedAnnouncedDate.value):'Fecha pendiente',
    };
  }
});
const startingTotals:PublicStandingTotals={played:0,wins:0,draws:0,losses:0,goalsFor:0,goalsAgainst:0,goalDifference:0,points:0};
const scheduledStandingRows=computed<PublicStandingRow[]>(()=>announcedStandings.value.map(item=>({
  key:item.entry_id,team:plannedTeam(item.entry_id),position:null,totals:startingTotals,
})));
function qualificationCutoff(groupNo:number|null){
  const rule=category.value?.rules?.qualification;
  if(groupNo!==null)return rule?.from==='groups'?rule.perGroup:0;
  if(!rule)return announced.value?.qualificationCount??0;
  return rule.from==='league'?rule.top:0;
}
const standingTables=computed(()=>(stats.value?.tables||[]).map(table=>{
  const cutoff=qualificationCutoff(table.groupNo);
  const hasResults=table.rows.some(row=>row.played>0);
  const tiedCounts=new Map<number,number>();
  for(const row of table.rows)if(row.unresolved)tiedCounts.set(row.position,(tiedCounts.get(row.position)??0)+1);
  const rows:PublicStandingRow[]=table.rows.map(row=>({
    key:row.entryId,team:displayTeam(teamMention(row.entryId),row.teamName),position:hasResults?row.position:null,
    shared:hasResults&&row.unresolved,qualified:hasResults&&placesQualify(row.position,tiedCounts.get(row.position)??1,position=>position<=cutoff),
    totals:row,
  }));
  return {...table,rows};
}));
const scorerRows=computed<PublicTeamListItem[]>(()=>visibleScorers.value.map((player,index)=>({
  key:`${player.name}-${index}`,team:displayTeam(teamMention(player.entryId),player.teamName),label:player.name,
  summary:player.teamName,rank:index+1,total:player.goals,
})));
const defenseRows=computed<PublicTeamListItem[]>(()=>defense.value.map((row,index)=>({
  key:row.entryId,team:displayTeam(teamMention(row.entryId),row.teamName),summary:`${row.played} PJ`,
  rank:index+1,total:`${row.goalsAgainst} GC`,
})));
const teamRows=computed<PublicTeamListItem[]>(()=>categoryTeams.value.map(item=>({key:item.entry_id,team:displayTeam(item)})));
const teamMatches = computed<TeamMatch[]>(() => {
  const selected = selectedTeam.value;
  if (!selected) return [];
  const actual = days.value.flatMap(day => day.matches
    .filter(match => match.home_team_id === selected.id || match.away_team_id === selected.id)
    .map(match => ({
      kind: 'partido' as const, id: match.id, home: match.home_name, away: match.away_name,
      homeEntryId: team(match.home_team_id)?.entry_id, awayEntryId: team(match.away_team_id)?.entry_id,
      date: match.match_date, time: match.match_time, round: dayTitle(day), status: match.result?.status,
      score: match.result ? `${match.result.score.home} : ${match.result.score.away}` : undefined,
    })));
  const planned = pendingAnnouncedRounds.value.flatMap(round => round.matches
    .filter(pair => pair.homeEntryId === selected.entry_id || pair.awayEntryId === selected.entry_id)
    .map(pair => ({
      kind: 'cruce' as const, id: `${round.ordinal}.${pair.homeEntryId}`,
      home: announced.value?.teams.find(item => item.entry_id === pair.homeEntryId)?.name || 'Por definir',
      away: announced.value?.teams.find(item => item.entry_id === pair.awayEntryId)?.name || 'Por definir',
      homeEntryId: pair.homeEntryId, awayEntryId: pair.awayEntryId,
      date: round.date, round: `Jornada ${round.ordinal}`,
    })));
  return [...actual, ...planned];
});
function openMatch(match:FanMatch){
  selectedTeam.value=null;
  selectedAnnouncedMatch.value=null;
  selectedMatch.value=match;
  if(!restoringNavigation)pushPublicNavigation('partidos',{kind:'partido',id:match.id});
}
function openTeam(item:FanTeam){
  selectedMatch.value=null;
  selectedAnnouncedMatch.value=null;
  selectedTeam.value=item;
  teamTab.value='players';
  if(!restoringNavigation)pushPublicNavigation('equipos',{kind:'equipo',id:item.entry_id});
}
function openTeamEntry(entryId:string){const item=teamsByEntry.value.get(entryId);if(item&&selectedTeam.value?.entry_id!==entryId)openTeam(item);}
function openBracketMatch(id:string){const match=days.value.flatMap(day=>day.matches).find(item=>item.id===id);if(match)openMatch(match);}
function openTeamMatch(row:PublicMatchListItem['detail']){
  if(row.kind==='partido'){openBracketMatch(row.id);return;}
  const match=resolveAnnouncedPair(announced.value?.rounds??[],row.id);
  if(match)openAnnouncedMatch(match.ordinal,match.pair);
}
function closeDetail(){
  if(!closePublicDetail(readPublicNavigation(location.search).view))restorePublicLocation();
}
function restorePublicLocation(){
  const epoch=++restoreEpoch;
  const state=readPublicNavigation(location.search),requested=viewToTab[state.view]||'matches';
  restoringNavigation=true;
  const match=state.detail?.kind==='partido'?props.fixture.flatMap(day=>day.matches).find(item=>item.id===state.detail?.id):undefined;
  const team=state.detail?.kind==='equipo'?props.teams.find(item=>item.entry_id===state.detail?.id):undefined;
  if(match||team)categoryId.value=(match||team)!.category_id;
  tab.value=tabs.value.some(item=>item.key===requested)?requested:tabs.value[0]?.key||'matches';
  selectedMatch.value=null;selectedAnnouncedMatch.value=null;selectedTeam.value=null;
  void nextTick(()=>{
    if(epoch!==restoreEpoch)return;
    if(match)openMatch(match);
    else if(team)openTeam(team);
    else if(state.detail?.kind==='cruce'){const match=resolveAnnouncedPair(announced.value?.rounds??[],state.detail.id);if(match)openAnnouncedMatch(match.ordinal,match.pair);}
    restoringNavigation=false;
  });
}
watch([announced,()=>props.loading], ([plan,loading])=>{
  if(plan&&!loading&&readPublicNavigation(location.search).detail?.kind==='cruce'&&!selectedAnnouncedMatch.value)restorePublicLocation();
});
watch(tab,value=>{if(!restoringNavigation&&!props.loading){pushPublicNavigation(tabToView[value]||'partidos');void nextTick(()=>window.scrollTo(0,0));}},{flush:'sync'});
watch(() => [currentTournament.value?.id, tab.value, props.loading, props.error] as const, ([id, value, loading, error]) => {
  if (id && !loading && !error && tabs.value.some(item => item.key === value)) recordFanView({id, section: tabToView[value]});
}, { immediate: true, flush: 'post' });
</script>

<template>
  <div class="public-tournament" :data-public-ready="!loading ? '' : undefined">
    <PublicTournamentHeader v-if="!selectedMatchView&&!selectedTeam" v-model:expanded="selectorOpen"
      :organization-name="organization?.name" :organization-logo="organization?.logo_id?'/api/v1/public/organizations/'+organization.id+'/logo':undefined"
      :title="currentTournament?.name" :emblem="currentTournament?.has_emblem&&organization?emblemUrl(organization.id,currentTournament.id):undefined"
      :tournaments="tournamentMenu" :selected-id="selectedTournamentId" :loading="loading" @back="emit('navigate','publico')" @select="chooseTournament" />
    <div v-if="loading" class="fan-status" role="status">Cargando…</div>
    <div v-if="error" class="fan-status error" role="alert">{{ error }}</div>
    <template v-if="currentTournament&&!loading&&!error">
      <div class="fan-category" v-if="categories.length>1" role="group" aria-label="Categoría"><button v-for="item in categories" :key="item.category_id" type="button" :aria-pressed="currentCategoryId===item.category_id" @click="categoryId=item.category_id">{{ item.category_name }}</button></div>
      <PublicMatchDetails v-if="selectedMatchView" :key="selectedMatch?.id || selectedAnnouncedMatch?.homeEntryId" :title="selectedMatchView.title"
        :home="selectedMatchView.home" :away="selectedMatchView.away" :organization-id="organization?.id"
        :state="selectedMatchView.status" :score="selectedMatchView.score" :metadata="selectedMatchView.metadata" :shootout="selectedMatchView.shootout"
        :events="matchDetail?.result?.events" :players="matchDetail?.result?.players"
        :loading="matchLoading && !matchDetail" :failed="matchError" @back="closeDetail" @open-team="openTeamEntry" @retry="matchRetry++" />
      <template v-else-if="selectedTeam">
        <PublicTeamHeader :team="displayTeam(selectedTeam)" :organization-id="organization?.id" @back="closeDetail" />
        <PublicTeamTabs v-model="teamTab">
          <template #players><PublicTeamRoster v-if="organization" :path="`/organizations/${organization.id}/categories/${selectedTeam.category_id}/teams/${selectedTeam.entry_id}/players`" :revision="resultsRevision" /></template>
          <template #matches><PublicTeamMatches :matches="teamMatches" @open="openTeamMatch" @open-team="openTeamEntry" /></template>
          <template #statistics>
            <PublicTeamStats :position="teamPosition" :totals="teamTotals" :tournament-goals="teamGoals" :scorers="teamTopScorers"
              :standings-href="standingsHref" :has-scorers-table="tabs.some(item=>item.key==='scorers')" :loading="statsLoading"
              :error="statsError?'No se pudieron cargar las estadísticas.':''" @navigate="openStatsSection" @retry="statsRetry++" />
          </template>
        </PublicTeamTabs>
      </template>
      <template v-else>
        <div class="public-section-tabs"><SportTabs v-model="tab" :tabs="tabs.map(item=>({...item,href:publicSectionHref(tabToView[item.key])}))" id="fan-sections" /></div>
        <p v-if="needsBracket&&bracketLoading&&!bracket" class="fan-status" role="status">Cargando cuadro…</p>
        <p v-if="needsBracket&&bracketFailed" class="fan-status" role="alert">No se pudo cargar el cuadro. <button type="button" class="text-action" @click="bracketRetry++">Reintentar</button></p>
        <p v-if="statsLoading" class="fan-status" role="status">Cargando estadísticas…</p>
        <div v-else-if="statsError" class="fan-status" role="alert">No se pudieron cargar las estadísticas. <button class="text-action" type="button" @click="statsRetry++">Reintentar</button></div>
        <section v-if="tab==='announced'&&announced" id="fan-sections-announced-panel" role="tabpanel" aria-labelledby="fan-sections-announced-tab" class="public-tournament-content">
          <div class="public-section-controls" role="group" aria-label="Vista del fixture"><button type="button" :aria-pressed="announcedView==='rounds'" @click="announcedView='rounds'">Jornadas</button><button type="button" :aria-pressed="announcedView==='finals'" @click="announcedView='finals'">Finales</button></div>
          <template v-if="announcedView==='rounds'">
          <div class="public-section-controls" role="group" aria-label="Jornadas del fixture"><button v-for="round in announced.rounds" :key="round.ordinal" type="button" :aria-pressed="announcedRound===round.ordinal" @click="announcedRound=round.ordinal">J{{ round.ordinal }}</button></div>
          <PublicMatchList :sections="matchSections.filter(section=>section.key==='round-'+announcedRound)" :organization-id="organization?.id"
            team-links @open="openTeamMatch" @open-team="openTeamEntry" />
          </template>
          <template v-else>
            <BracketView v-if="bracket" :rounds="bracketRounds" :dates-by-size="playoffDatesBySize(announced.playoffDates)" :navigation-key="currentCategoryId" :teams="categoryTeams" :organization-id="organization?.id" team-links @open-match="openBracketMatch" @open-team="openTeamEntry" />
            <template v-else-if="!bracketLoading&&!bracketFailed"><p class="fan-plan-note">Cuartos: sorteo presencial · Semifinales: {{ announced.semifinalPairing==='in_person_draw'?'sorteo presencial':'cruces por confirmar' }}</p><BracketView :rounds="announcedFinals" :dates-by-size="playoffDatesBySize(announced.playoffDates)" planned /></template>
          </template>
        </section>
        <section v-if="tab==='matches'" id="fan-sections-matches-panel" role="tabpanel" aria-labelledby="fan-sections-matches-tab" class="public-tournament-content">
          <div v-if="canOpenBracket" class="public-section-controls" role="group" aria-label="Vista de partidos">
            <button type="button" :aria-pressed="matchesView==='days'" @click="matchesView='days'">{{ usesJornadas?'Jornadas':'Fechas' }}</button>
            <button type="button" :aria-pressed="matchesView==='bracket'" @click="matchesView='bracket'">Cuadro</button>
          </div>
          <template v-if="!canOpenBracket || matchesView==='days'">
            <p v-if="!matchSections.length" class="fan-empty">Aún no hay partidos.</p>
            <PublicMatchList :sections="matchSections" :organization-id="organization?.id" :schedule-key="currentCategoryId"
              :time-zone="currentTournament.timezone" @open="openTeamMatch" />
          </template>
          <template v-else>
            <BracketView v-if="bracket" :rounds="bracketRounds" :navigation-key="currentCategoryId" :teams="categoryTeams" :organization-id="organization?.id" @open-match="openBracketMatch" />
            <p v-else-if="!bracketLoading&&!bracketFailed" class="fan-empty">Aún no hay cruces publicados.</p>
          </template>
        </section>

        <section v-if="tab==='standings'" id="fan-sections-standings-panel" role="tabpanel" aria-labelledby="fan-sections-standings-tab" class="public-tournament-content">
          <PublicStandingsTable v-if="announcedMode&&announced" :rows="scheduledStandingRows" :organization-id="organization?.id" @open-team="openTeamEntry" />
          <template v-else>
          <div v-if="leagueBracket" class="public-section-controls" role="group" aria-label="Fases de clasificación"><button type="button" :aria-pressed="standingsView==='league'" @click="standingsView='league'">Liguilla</button><button type="button" :aria-pressed="standingsView==='bracket'" @click="standingsView='bracket'">Eliminación</button></div>
          <template v-if="!leagueBracket||standingsView==='league'">
            <p v-if="!statsLoading && !statsError && !stats?.available" class="fan-empty">Aún sin clasificación publicada.</p>
            <PublicStandingsTable v-for="table in standingTables" :key="String(table.groupNo)" :rows="table.rows"
              :group="table.groupNo===null?undefined:'Grupo '+table.groupNo" :organization-id="organization?.id" @open-team="openTeamEntry" />
          </template>
          <BracketView v-else-if="bracket" :rounds="bracketRounds" :navigation-key="currentCategoryId" :teams="categoryTeams" :organization-id="organization?.id" team-links @open-match="openBracketMatch" @open-team="openTeamEntry" />
          <p v-else-if="!bracketLoading&&!bracketFailed" class="fan-empty">Aún no hay cruces publicados.</p>
          </template>
        </section>
        <section v-if="tab==='scorers'" id="fan-sections-scorers-panel" role="tabpanel" aria-labelledby="fan-sections-scorers-tab" class="public-tournament-content">
          <p v-if="!statsLoading && !statsError && !scorerRows.length" class="fan-empty">Aún no hay goleadores publicados.</p>
          <PublicTeamList :items="scorerRows" :organization-id="organization?.id" @open-team="openTeamEntry" />
        </section>
        <section v-if="tab==='defense'" id="fan-sections-defense-panel" role="tabpanel" aria-labelledby="fan-sections-defense-tab" class="public-tournament-content">
          <p v-if="!statsLoading && !statsError && !defenseRows.length" class="fan-empty">Aún no hay partidos oficiales.</p>
          <PublicTeamList :items="defenseRows" :organization-id="organization?.id" @open-team="openTeamEntry" />
        </section>
        <section v-if="tab==='teams'" id="fan-sections-teams-panel" role="tabpanel" aria-labelledby="fan-sections-teams-tab" class="public-tournament-content">
          <p v-if="!teamRows.length" class="fan-empty">Aún no hay equipos publicados.</p>
          <PublicTeamList :items="teamRows" :organization-id="organization?.id" @open-team="openTeamEntry" />
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.fan-status{max-width:880px;margin:auto;padding:16px;color:#587066;font-size:.78rem}
.fan-status.error{color:#a82c31}
.fan-empty{padding:18px 0;color:#587066;font-size:.78rem}
.fan-category{display:flex;gap:8px;max-width:880px;margin:auto;padding:8px 16px 0;overflow-x:auto}
.fan-category button{min-height:44px;flex:none;border:1px solid #cddbd6;border-radius:999px;background:#fff;padding:6px 12px;font:inherit;font-size:.75rem;font-weight:700;color:#48645a}
.fan-category button[aria-pressed=true]{border-color:#0c6c49;background:#dcf3e7;color:#075a3b}
.fan-plan-note{margin:10px 0 15px;color:#425f53;font-size:.8rem;line-height:1.5}
</style>
