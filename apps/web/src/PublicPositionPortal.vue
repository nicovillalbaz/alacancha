<script setup lang="ts">
import {computed,nextTick,onMounted,onUnmounted,ref,shallowRef,watch} from 'vue';
import type {MatchScore,PositionCompetition,PositionResult,PublicLiveScore} from '@torneos/shared';
import SportTabs from './SportTabs.vue';
import PublicTournamentHeader from './PublicTournamentHeader.vue';
import PublicTeamHeader from './PublicTeamHeader.vue';
import PublicTeamTabs from './PublicTeamTabs.vue';
import PublicTeamLink from './PublicTeamLink.vue';
import PublicMatchList from './PublicMatchList.vue';
import PublicStandingsTable from './PublicStandingsTable.vue';
import PublicTeamList from './PublicTeamList.vue';
import {closePublicDetail,pushPublicNavigation,readPublicNavigation,publicSectionHref,type TeamMatch} from './public-navigation.ts';
import {trackPublicListScroll} from './match-list-navigation.ts';
import {recordFanView} from './public-visits.ts';
import {lazyScreen} from './lazy-screen.ts';
import {createPublicReads,mergeLiveScore,PUBLIC_SCORER_LIMIT,publicPositionView,type PublicFixtureMatchDetail,type PublicMatchResult,type PublicPositionView} from './public-reads.ts';
import './public-tournament.css';
import {placesQualify,publicTeamRecord,type PublicDisplayTeam,type PublicMatchListItem,type PublicMatchSection,type PublicStandingRow,type PublicTeamListItem} from './public-display.ts';

const PublicMatchDetails=lazyScreen(()=>import('./PublicMatchDetails.vue'));
const PublicTeamRoster=lazyScreen(()=>import('./PublicTeamRoster.vue'));
const PublicTeamStats=lazyScreen(()=>import('./PublicTeamStats.vue'));
const PublicTeamMatches=lazyScreen(()=>import('./PublicTeamMatches.vue'));

type Slot={slot_code:string;entry_id:string|null;team_id:string|null;team_name:string|null;color:string|null;has_shield:boolean};
type Team={entry_id:string;team_id:string;team_name:string;color:string|null;has_shield:boolean};
type Game={code:string;stage:'groups'|'quarterfinal'|'quadrangular';sporting_round:string;jornada_no:number|null;planned_date:string|null;home_ref:string;away_ref:string};
export type PublicDraw={tournament_id:string;tournament_name:string;public_slug:string|null;has_emblem:boolean;timezone?:string;category_id:string;category_name:string;revision:number;snapshot:{blueprint:{name:string;opening_first_date:string;opening_second_date:string};slots:Slot[];teams?:Team[];games:Game[]}};
export type PublicDrawLink=Omit<PublicDraw,'snapshot'>;
type Competition={available:boolean;competition?:PositionCompetition;results?:PositionResult[];matches?:Array<{code:string;match_id:string}>;liveScores?:PublicLiveScore[];players?:Array<{registrationId:string;entryId:string;goals:number;name:string}>;defense?:Array<{entryId:string;played:number;goalsAgainst:number}>;titleExtra?:{decision:'no_extra'|'extra';matchId:string|null;homeEntryId:string|null;awayEntryId:string|null;date:string|null;score:{home:number;away:number;homePenalties:number;awayPenalties:number}|null;winnerEntryId:string|null}|null};
export type PublicPositionStart={categoryId:string;drawRevision:number;resultsRevision:number;section:{view:PublicPositionView;data:Competition}};
type FixtureDay={matches:PublicFixtureMatchDetail[]};
const readPublic = createPublicReads();
const props=defineProps<{organization:{id:string;name:string;logo_id?:string|null}|null;draws:PublicDraw[];menu:PublicDrawLink[];startup:PublicPositionStart|null;selectedTournamentId:string;resultsRevision:number;liveScores:Record<string,PublicLiveScore>}>();
const emit=defineEmits<{navigate:[path:string]}>();
const current=computed(()=>props.draws.find(item=>item.tournament_id===props.selectedTournamentId)||props.draws[0]);
const tabToView:Record<string,string>={matches:'partidos',fixture:'fixture',classification:'clasificacion',scorers:'goleadores',defense:'valla',teams:'equipos'};
const publicTabs = [
  {key:'matches',label:'Partidos',icon:'ball'},{key:'fixture',label:'Fixture',icon:'calendar'},
  {key:'classification',label:'Clasificación',icon:'chart'},{key:'scorers',label:'Goleadores',icon:'ball'},
  {key:'defense',label:'Valla',icon:'shield'},{key:'teams',label:'Equipos',icon:'users'},
];
const viewToTab=Object.fromEntries(Object.entries(tabToView).map(([key,value])=>[value,key]));
let restoringNavigation=false;
const tab=ref(viewToTab[readPublicNavigation(location.search).view]||'matches'),fixtureTab=ref('dates'),classificationTab=ref('groups'),groupTab=ref<'A'|'B'>('A');
const selectedRound=ref('F1'),selectedDay=ref(0),selectorOpen=ref(!props.selectedTournamentId);
const competitionLoading=ref(false),error=ref(''),competitionRetry=ref(0);
const selectedMatch=ref<PublicFixtureMatchDetail|null>(null),selectedGame=ref<Game|null>(null);
const selectedTeam=ref<Team|null>(null);
const teamTab=ref('players');
const extraCode='extra';
const selectedExtra=computed(()=>selectedGame.value?.code===extraCode);
trackPublicListScroll(()=>selectedGame.value?.code||selectedTeam.value?.entry_id||'');
type LoadedSection={revision:number;loadedAt:number;data:Competition};
const sections=shallowRef<Partial<Record<PublicPositionView,LoadedSection>>>({});
const scope=computed(()=>`${props.organization?.id}:${current.value?.category_id}:${current.value?.revision}`);
const view=computed(()=>{
  if(selectorOpen.value)return null;
  if(selectedTeam.value)return teamTab.value==='statistics'?'clasificacion':teamTab.value==='matches'?'resumen':null;
  if(selectedGame.value)return 'resumen';
  return publicPositionView(tabToView[tab.value]);
});
const activeSection=computed(()=>view.value?sections.value[view.value]:undefined);
const competition=computed(()=>activeSection.value?.data||null);
const scoreSection=computed(()=>view.value==='clasificacion'?sections.value.clasificacion:sections.value.resumen);
const scoreData=computed(()=>scoreSection.value?.data);
const titleExtra=computed(()=>scoreData.value?.titleExtra??sections.value.clasificacion?.data.titleExtra);
const requestedSections=computed<PublicPositionView[]>(()=>{
  if(!view.value||view.value==='equipos')return [];
  return selectedTeam.value&&teamTab.value==='statistics'?[view.value,'goleadores']:[view.value];
});
let displayedScope='';
watch([scope,requestedSections,()=>props.resultsRevision,competitionRetry,()=>props.startup],async([key,resources,revision,attempt,startup],_previous,onCleanup)=>{
  if(displayedScope!==key){
    displayedScope=key;
    sections.value={};
  }
  const category=current.value;
  const org=props.organization?.id;
  error.value='';
  competitionLoading.value=false;
  if(!org||!category||!resources.length)return;
  if(startup&&resources.includes(startup.section.view)&&!sections.value[startup.section.view]&&
    startup.categoryId===category.category_id&&startup.drawRevision===category.revision&&startup.resultsRevision===revision){
    sections.value={...sections.value,[startup.section.view]:{revision,loadedAt:Date.now(),data:startup.section.data}};
  }
  const stale=resources.filter(resource=>{
    const previous=sections.value[resource];
    return previous?.revision!==revision||Date.now()-previous.loadedAt>=15_000;
  });
  competitionLoading.value=stale.some(resource=>!sections.value[resource]);
  if(!stale.length)return;
  let active=true;
  onCleanup(()=>{active=false;});
  const loaded=await Promise.allSettled(stale.map(async resource=>{
    const query=resource==='resumen'?'resumen=1':`vista=${resource}`;
    const data=await readPublic<Competition>(`/organizations/${org}/draws/${category.category_id}/competition?${query}`,`${key}:${revision}:${attempt}`);
    return {resource,data};
  }));
  if(!active)return;
  const updated={...sections.value};
  for(const result of loaded){
    if(result.status==='rejected')error.value='No se pudo cargar esta sección.';
    else updated[result.value.resource]={revision,loadedAt:Date.now(),data:result.value.data};
  }
  sections.value=updated;
  competitionLoading.value=false;
},{immediate:true});
watch(()=>current.value?.tournament_id,()=>{
  selectedRound.value='F1';selectedDay.value=days.value[0]??0;restorePublicLocation();
});
const slots=computed(()=>new Map((current.value?.snapshot.slots||[]).map(slot=>[slot.slot_code,slot])));
const teams=computed<Team[]>(()=>current.value?.snapshot.teams||current.value?.snapshot.slots.filter(slot=>slot.entry_id&&slot.team_id&&slot.team_name).map(slot=>({entry_id:slot.entry_id!,team_id:slot.team_id!,team_name:slot.team_name!,color:slot.color,has_shield:slot.has_shield}))||[]);
const byEntry=computed(()=>new Map(teams.value.map(team=>[team.entry_id,team])));
const allGames=computed(()=>(current.value?.snapshot.games||[]).map((game,index)=>({...game,index})));
const rounds=computed(()=>[...new Set(allGames.value.map(game=>game.sporting_round))]);
const roundGames=computed(()=>allGames.value.filter(game=>game.sporting_round===selectedRound.value));
const pendingOpening=computed(()=>allGames.value.filter(game=>game.jornada_no===null));
const days=computed(()=>[...(pendingOpening.value.length?[0]:[]),...[...new Set(allGames.value.map(game=>game.jornada_no).filter((day):day is number=>day!==null))].sort((a,b)=>a-b)]);
watch(days,available=>{if(!available.includes(selectedDay.value))selectedDay.value=available[0]??0;},{immediate:true});
const dayGames=computed(()=>allGames.value.filter(game=>selectedDay.value===0?game.jornada_no===null:game.jornada_no===selectedDay.value));
const nearbyDays=computed(()=>{if(selectedDay.value<3||!dayGames.value.length)return [];const following=days.value.filter(day=>day>selectedDay.value&&allGames.value.some(game=>game.jornada_no===day)).slice(0,selectedDay.value>=10?2:1);return following.length?following:days.value.filter(day=>day===selectedDay.value-1&&allGames.value.some(game=>game.jornada_no===day));});
const extraGame=computed<Game|undefined>(()=>titleExtra.value?.decision==='extra'&&titleExtra.value.matchId?{
  code:extraCode,stage:'quadrangular',sporting_round:'Partido extra',jornada_no:null,planned_date:titleExtra.value.date,
  home_ref:'Por definir',away_ref:'Por definir',
}:undefined);
const results=computed(()=>new Map((scoreData.value?.results||[]).map(result=>[result.code,result])));
const tournamentMenu=computed(()=>props.menu.map(draw=>({
  id:draw.tournament_id,name:draw.tournament_name,
  emblem:draw.has_emblem&&props.organization?'/api/v1/public/organizations/'+props.organization.id+'/tournaments/'+draw.tournament_id+'/emblem':undefined,
})));
const matches=computed(()=>{
  const published=new Map((scoreData.value?.matches||[]).map(match=>[match.code,match.match_id]));
  if(extraGame.value&&titleExtra.value?.matchId)published.set(extraCode,titleExtra.value.matchId);
  return published;
});
const loadedLiveScores=computed(()=>new Map(scoreData.value?.liveScores?.map(score=>[score.matchId,score])));
function liveForMatch(matchId: string | undefined) {
  if(!matchId)return;
  const initial=loadedLiveScores.value.get(matchId), update=props.liveScores[matchId];
  return update&&(!initial||update.revision>=initial.revision)?update:initial;
}
const scorers=computed(()=>(competition.value?.players||[]).filter(player=>player.goals>0)
  .sort((a,b)=>b.goals-a.goals||a.name.localeCompare(b.name)).slice(0,PUBLIC_SCORER_LIMIT));
const defense=computed(()=>[...(competition.value?.defense||[])].filter(team=>team.played>0).sort((a,b)=>a.goalsAgainst-b.goalsAgainst||b.played-a.played));
function refName(code:string){const assigned=slots.value.get(code)?.team_name;if(assigned)return assigned;if(/^[1-4][AB]$/.test(code))return `${code[0]}.º Grupo ${code[1]}`;if(/^S[1-4]$/.test(code))return `${code[1]}.º entre ganadores`;return code;}
const teamTopScorers=computed(()=>(sections.value.goleadores?.data.players||[])
  .filter(player=>player.entryId===selectedTeam.value?.entry_id&&player.goals>0)
  .sort((a,b)=>b.goals-a.goals||a.name.localeCompare(b.name)).slice(0,3));
const teamStanding=computed(()=>{
  const competition=sections.value.clasificacion?.data.competition;
  const id=selectedTeam.value?.entry_id;
  if(!id||!competition?.official.groups)return undefined;
  const standing=(table:PositionCompetition['final'])=>{
    const row=table?.groups.find(row=>row.teamIds.includes(id));
    const totals=table?.totals.find(row=>row.teamId===id);
    if(row&&totals)return {row,totals};
  };
  const final=competition.official.quadrangular?standing(competition.final):undefined;
  if(final)return {...final,phase:'quadrangular',group:undefined,label:'Finales'} as const;
  const groupA=standing(competition.groupA),groupB=standing(competition.groupB);
  if(groupA)return {...groupA,phase:'groups',group:'A',label:'Grupo A'} as const;
  if(groupB)return {...groupB,phase:'groups',group:'B',label:'Grupo B'} as const;
  const general=standing(competition.general);
  if(general)return {...general,phase:'general',group:undefined,label:'Tabla general'} as const;
});
const teamPosition=computed(()=>{
  const position=teamStanding.value;
  if(position)return `${position.row.position}.º${position.row.unresolved?' (empate)':''} · ${position.label}`;
});
const teamRecord=computed(()=>{
  const id=selectedTeam.value?.entry_id, data=sections.value.clasificacion?.data;
  if(!id||!data)return undefined;
  const extra=data.titleExtra;
  return publicTeamRecord(id,[
    ...(data.results||[]).map(match=>({homeId:match.homeEntryId,awayId:match.awayEntryId,homeGoals:match.homeGoals,awayGoals:match.awayGoals})),
    ...(extra?.score?[{homeId:extra.homeEntryId,awayId:extra.awayEntryId,homeGoals:extra.score.home,awayGoals:extra.score.away}]:[]),
  ]);
});
function openStatsSection(section:'clasificacion'|'goleadores'){
  if(section==='clasificacion'){
    classificationTab.value=teamStanding.value?.phase||'groups';
    const group=teamStanding.value?.group||current.value?.snapshot.slots.find(slot=>slot.entry_id===selectedTeam.value?.entry_id)?.slot_code[0];
    if(group==='A'||group==='B')groupTab.value=group;
  }
  pushPublicNavigation(section,null,false,()=>{
    restorePublicLocation();
    void nextTick(()=>window.scrollTo(0,0));
  });
}
function gameTeam(game:Game,side:'home'|'away'){
  const field=side==='home'?'homeEntryId':'awayEntryId';
  const participants=game.code===extraCode?titleExtra.value:scoreData.value?.competition?.participants[game.code];
  const id=participants?.[field];
  return id?byEntry.value.get(id):slots.value.get(side==='home'?game.home_ref:game.away_ref);
}
function gameName(game:Game,side:'home'|'away'){return gameTeam(game,side)?.team_name||refName(side==='home'?game.home_ref:game.away_ref);}
function gameResult(game:Game):PublicMatchResult|null{
  const extra=game.code===extraCode?titleExtra.value?.score:null;
  const official=results.value.get(game.code);
  if(extra)return {status:'official',score:{home:extra.home,away:extra.away},shootout:{home:extra.homePenalties,away:extra.awayPenalties}};
  if(official)return {status:'official',score:{home:official.homeGoals,away:official.awayGoals},shootout:{home:official.homePenalties,away:official.awayPenalties}};
  return mergeLiveScore(null,liveForMatch(matches.value.get(game.code)));
}
function scoreLabel(score: MatchScore | undefined){return score?`${score.home} : ${score.away}`:undefined;}
function result(game:Game){return scoreLabel(gameResult(game)?.score)||'–';}
const teamMatches=computed<TeamMatch[]>(()=>{
  const entryId=selectedTeam.value?.entry_id;
  if(!entryId)return [];
  const games=extraGame.value?[...allGames.value,extraGame.value]:allGames.value;
  return games.filter(game=>gameTeam(game,'home')?.entry_id===entryId||gameTeam(game,'away')?.entry_id===entryId).map(game=>{
    const result=gameResult(game);
    return {
      kind:'partido',id:game.code,home:gameName(game,'home'),away:gameName(game,'away'),
      homeEntryId:gameTeam(game,'home')?.entry_id,awayEntryId:gameTeam(game,'away')?.entry_id,
      date:game.planned_date,round:game.jornada_no?dayTitle(game.jornada_no):roundTitle(game.sporting_round),
      status:result?.status,score:scoreLabel(result?.score),
    };
  });
});
function date(value:string|null){if(!value)return 'Por definir';const [year,month,day]=value.slice(0,10).split('-');return `${day}/${month}/${year}`;}
function gameDate(game:Game){return game.planned_date?date(game.planned_date):game.sporting_round==='F1'?`${date(current.value?.snapshot.blueprint.opening_first_date||null)} / ${date(current.value?.snapshot.blueprint.opening_second_date||null)}`:'Por definir';}
function roundLabel(value:string){return /^F\d+$/.test(value)?`F${value.slice(1)}`:value==='Cuartos'?'Cuartos':value.replace('Cuadrangular ','Final ');}
function roundTitle(value:string){return /^F\d+$/.test(value)?`Fecha ${value.slice(1)}`:value.replace('Cuadrangular ','Final ');}
function dayTitle(value:number){return value===0?'J1/J2 por definir':`Jornada ${value}`;}
function dayDate(value:number){if(value===0)return `${date(current.value?.snapshot.blueprint.opening_first_date||null)} / ${date(current.value?.snapshot.blueprint.opening_second_date||null)}`;if(value===1)return date(current.value?.snapshot.blueprint.opening_first_date||null);if(value===2)return date(current.value?.snapshot.blueprint.opening_second_date||null);return date(allGames.value.find(game=>game.jornada_no===value)?.planned_date||null);}
function displayTeam(team:Team|Slot|undefined,name=team?.team_name||'Por definir'):PublicDisplayTeam {
  return {name,teamId:team?.team_id,entryId:team?.entry_id,color:team?.color,hasShield:team?.has_shield};
}
function matchItem(game:Game):PublicMatchListItem {
  const result=gameResult(game);
  const penalties=result?.shootout;
  return {
    detail:{kind:'partido',id:game.code},
    home:displayTeam(gameTeam(game,'home'),gameName(game,'home')),
    away:displayTeam(gameTeam(game,'away'),gameName(game,'away')),
    date:game.planned_date,label:game.code===extraCode?undefined:roundTitle(game.sporting_round),score:scoreLabel(result?.score),
    status:result?.status,
    shootout:penalties&&(penalties.home||penalties.away)?scoreLabel(penalties):undefined,
  };
}
const matchSections=computed<PublicMatchSection[]>(()=>{
  const byDay=new Map<number,PublicMatchListItem[]>();
  for(const game of allGames.value){
    const key=game.jornada_no??0;
    const item=matchItem(game), group=byDay.get(key);
    if(group)group.push(item);
    else byDay.set(key,[item]);
  }
  const sections:PublicMatchSection[]=days.value.map(day=>{
    const matches=byDay.get(day)??[];
    const opening=current.value?.snapshot.blueprint;
    const dates=day===0&&opening?[opening.opening_first_date,opening.opening_second_date]:undefined;
    return {key:day,title:dayTitle(day),dateLabel:day===0||!matches.some(match=>match.date)?dayDate(day):undefined,dates,matches};
  });
  if(extraGame.value)sections.push({key:extraCode,title:'Partido extra',matches:[matchItem(extraGame.value)]});
  return sections;
});
const fixtureRoundSections=computed<PublicMatchSection[]>(()=>[{
  key:selectedRound.value,title:roundTitle(selectedRound.value),
  matches:roundGames.value.map(game=>({...matchItem(game),label:game.jornada_no?`J${game.jornada_no}`:'J1/J2'})),
}]);
const fixtureDaySections=computed<PublicMatchSection[]>(()=>{
  const adjacent=new Set(nearbyDays.value);
  return matchSections.value.filter(section=>section.key===selectedDay.value||adjacent.has(Number(section.key)))
    .map(section=>adjacent.has(Number(section.key))?{...section,selectDay:Number(section.key)}:section)
    .sort((a,b)=>Number(b.key===selectedDay.value)-Number(a.key===selectedDay.value));
});
const selectedMatchView=computed(()=>{
  const game=selectedGame.value;
  if(!game)return;
  const item=matchItem(game), detail=selectedMatch.value;
  const listed=gameResult(game), saved=detail?.result;
  const result=listed?.status==='official'?listed:mergeLiveScore(saved??listed,liveForMatch(matches.value.get(game.code)));
  const shootout=result?.shootout;
  return {
    home:detail?{...item.home,name:detail.home_name}:item.home,away:detail?{...item.away,name:detail.away_name}:item.away,
    title:game.code===extraCode?'Partido extra':`${roundTitle(game.sporting_round)} · ${dayTitle(game.jornada_no??0)}`,
    metadata:[detail?.match_date?date(detail.match_date):gameDate(game),detail?.match_time,detail?.venue_name].filter(Boolean).join(' · '),
    score:result?.score,status:result?.status,
    shootout:shootout&&(shootout.home||shootout.away)?`${shootout.home} : ${shootout.away}`:item.shootout,
  };
});
const groupQualifyingSeeds=computed(()=>new Set(allGames.value.filter(game=>game.stage==='quarterfinal')
  .flatMap(game=>[game.home_ref,game.away_ref])));
function standingRows(table:PositionCompetition['final']|undefined, group?:'A'|'B'):PublicStandingRow[] {
  if(!table)return [];
  const totals=new Map(table.totals.map(row=>[row.teamId,row]));
  const hasResults=table.totals.some(row=>row.played>0);
  return table.groups.flatMap(rank=>rank.teamIds.map(id=>({
    key:id,team:displayTeam(byEntry.value.get(id)),position:hasResults?rank.position:null,shared:hasResults&&rank.unresolved,
    qualified:hasResults&&!!group&&placesQualify(rank.position,rank.teamIds.length,position=>groupQualifyingSeeds.value.has(`${position}${group}`)),
    totals:totals.get(id),
  })));
}
const groupStandingRows=computed<PublicStandingRow[]>(()=>{
  const data=competition.value?.competition,group=groupTab.value;
  if(data?.official.groups)return standingRows(group==='A'?data.groupA:data.groupB,group);
  return (current.value?.snapshot.slots||[]).filter(slot=>slot.slot_code.startsWith(group)).map(slot=>({
    key:slot.slot_code,team:displayTeam(slot,slot.team_name||'Por sortear'),position:null,emptyPosition:slot.slot_code,
  }));
});
const generalStandingRows=computed<PublicStandingRow[]>(()=>{
  const data=competition.value?.competition;
  if(data?.official.groups)return standingRows(data.general);
  return (current.value?.snapshot.slots||[]).map(slot=>({
    key:slot.slot_code,team:displayTeam(slot,slot.team_name||`${slot.slot_code} · Por sortear`),position:null,
  }));
});
const finalStandingRows=computed<PublicStandingRow[]>(()=>{
  const data=competition.value?.competition;
  if(data?.official.quadrangular)return standingRows(data.final);
  return [1,2,3,4].map(seed=>({key:seed,team:displayTeam(undefined),position:null,emptyPosition:String(seed)}));
});
const scorerRows=computed<PublicTeamListItem[]>(()=>scorers.value.map((player,index)=>{
  const team=byEntry.value.get(player.entryId);
  return {key:player.registrationId,team:displayTeam(team,team?.team_name||'Equipo'),label:player.name,summary:team?.team_name,rank:index+1,total:player.goals};
}));
const defenseRows=computed<PublicTeamListItem[]>(()=>defense.value.map((record,index)=>({
  key:record.entryId,team:displayTeam(byEntry.value.get(record.entryId)),summary:`${record.played} PJ`,rank:index+1,total:`${record.goalsAgainst} GC`,
})));
const teamRows=computed<PublicTeamListItem[]>(()=>teams.value.map(team=>({key:team.entry_id,team:displayTeam(team)})));
function chooseTournament(id:string){selectorOpen.value=false;if(id!==current.value?.tournament_id)emit('navigate',`publico/${props.organization?.id}/${id}`);}
const matchLoading=ref(false),matchFailed=ref(false),matchRetry=ref(0);
function openMatch(code:string){
  const game=code===extraCode?extraGame.value:allGames.value.find(item=>item.code===code);
  if(!game)return;
  if(selectedGame.value?.code!==code)selectedMatch.value=null;
  selectedTeam.value=null;
  selectedGame.value=game;
  if(!restoringNavigation)pushPublicNavigation('partidos',{kind:'partido',id:code});
}
const selectedMatchId=computed(()=>selectedGame.value?matches.value.get(selectedGame.value.code):undefined);
watch([()=>selectedGame.value?.code,()=>scoreSection.value?.revision,selectedMatchId,()=>liveForMatch(selectedMatchId.value)?.revision,scope,matchRetry],
  async([code,revision,id,liveRevision,key,attempt],_previous,onCleanup)=>{
    matchLoading.value=false;
    matchFailed.value=false;
    if(!code||revision!==props.resultsRevision)return;
    if(!id||!props.organization?.id){selectedMatch.value=null;return;}
    matchLoading.value=true;
    let active=true;
    onCleanup(()=>{active=false;});
    try{
      const days=await readPublic<FixtureDay[]>(`/organizations/${props.organization.id}/fixture?partido=${id}`,`${key}:${revision}:${liveRevision??''}:${attempt}`);
      if(active){
        selectedMatch.value=days[0]?.matches.find(match=>match.id===id)||null;
        matchFailed.value=!selectedMatch.value;
      }
    }catch{
      if(active)matchFailed.value=true;
    }finally{
      if(active)matchLoading.value=false;
    }
  });
watch(()=>current.value?.revision,()=>{
  if(!selectedGame.value||selectedExtra.value)return;
  selectedMatch.value=null;
  selectedGame.value=allGames.value.find(item=>item.code===selectedGame.value?.code)||null;
  if(!selectedGame.value)pushPublicNavigation(tabToView[tab.value]||'partidos',null,true);
});
function openTeam(team:Team) {
  selectedMatch.value=null;
  selectedGame.value=null;
  selectedTeam.value=team;
  teamTab.value='players';
  if (!restoringNavigation) pushPublicNavigation('equipos',{kind:'equipo',id:team.entry_id});
}
function openTeamEntry(entryId:string){const team=byEntry.value.get(entryId);if(team&&selectedTeam.value?.entry_id!==entryId)openTeam(team);}
function closeDetail(){if(!closePublicDetail(readPublicNavigation(location.search).view))restorePublicLocation();}
watch(extraGame,game=>{
  const detail=readPublicNavigation(location.search).detail;
  if(game&&detail?.kind==='partido'&&detail.id===extraCode)selectedGame.value=game;
});
function restorePublicLocation(){
  const state=readPublicNavigation(location.search);
  restoringNavigation=true;
  tab.value=viewToTab[state.view]||'matches';
  selectedMatch.value=null;selectedGame.value=null;selectedTeam.value=null;
  if(state.detail?.kind==='partido')void openMatch(state.detail.id);
  else if(state.detail?.kind==='equipo'){const team=teams.value.find(item=>item.entry_id===state.detail?.id);if(team)void openTeam(team);}
  void nextTick(()=>{restoringNavigation=false;});
}
watch(tab,value=>{if(!restoringNavigation){pushPublicNavigation(tabToView[value]||'partidos');void nextTick(()=>window.scrollTo(0,0));}},{flush:'sync'});
watch(() => [props.selectedTournamentId, current.value?.tournament_id, tab.value, competitionLoading.value] as const, ([selectedId, id, value, loading]) => {
  if (id && selectedId === id && !loading) recordFanView({id, section: tabToView[value]});
}, { immediate: true, flush: 'post' });
onMounted(()=>{restorePublicLocation();window.addEventListener('popstate',restorePublicLocation);});
onUnmounted(()=>window.removeEventListener('popstate',restorePublicLocation));
</script>

<template>
  <div class="public-tournament" :data-public-ready="!competitionLoading || competition ? '' : undefined">
    <PublicTournamentHeader v-if="!selectedGame&&!selectedTeam" v-model:expanded="selectorOpen"
      :organization-name="organization?.name" :organization-logo="organization?.logo_id?'/api/v1/public/organizations/'+organization.id+'/logo':undefined"
      :title="current?.tournament_name" :emblem="tournamentMenu.find(item=>item.id===current?.tournament_id)?.emblem"
      :tournaments="tournamentMenu" :selected-id="current?.tournament_id" @back="emit('navigate','publico')" @select="chooseTournament" />
    <template v-if="current&&!selectorOpen&&!selectedGame&&!selectedTeam">
      <div class="public-section-tabs"><SportTabs v-model="tab" :tabs="publicTabs.map(item=>({...item,href:publicSectionHref(tabToView[item.key])}))" id="public-position" /></div>
      <main class="public-tournament-content">
        <div v-if="error" class="public-error" role="alert">{{ error }} <button type="button" @click="competitionRetry++">Reintentar</button></div>
        <div v-if="competitionLoading&&!competition&&tab!=='matches'&&tab!=='fixture'" class="public-hint" role="status">Cargando esta sección…</div>
        <section v-else-if="tab==='matches'" id="public-position-matches-panel" role="tabpanel" aria-labelledby="public-position-matches-tab">
          <PublicMatchList :sections="matchSections" :organization-id="organization?.id" :schedule-key="current.category_id"
            :time-zone="current.timezone" public-draw @open="openMatch($event.id)" />
        </section>
        <section v-else-if="tab==='fixture'" id="public-position-fixture-panel" role="tabpanel" aria-labelledby="public-position-fixture-tab">
          <div class="public-section-controls" role="group" aria-label="Vista de fixture"><button type="button" :aria-pressed="fixtureTab==='dates'" @click="fixtureTab='dates'">Fechas</button><button type="button" :aria-pressed="fixtureTab==='days'" @click="fixtureTab='days'">Jornadas</button></div>
          <template v-if="fixtureTab==='dates'">
            <div class="public-section-controls" role="group" aria-label="Fecha deportiva">
              <button v-for="round in rounds" :key="round" type="button" :aria-pressed="selectedRound===round"
                @click="selectedRound=round;($event.currentTarget as HTMLElement).scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})">{{ roundLabel(round) }}</button>
            </div>
            <PublicMatchList :sections="fixtureRoundSections" :organization-id="organization?.id" public-draw team-links @open="openMatch($event.id)" @open-team="openTeamEntry" />
          </template>
          <template v-else>
            <div class="public-section-controls" role="group" aria-label="Jornada">
              <button v-for="day in days" :key="day" type="button" :aria-pressed="selectedDay===day"
                @click="selectedDay=day;($event.currentTarget as HTMLElement).scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})">{{ day===0?'J1/J2':'J'+day }}</button>
            </div>
            <p v-if="!dayGames.length" class="public-hint">Aún sin partidos asignados.</p>
            <PublicMatchList :sections="fixtureDaySections" :organization-id="organization?.id" public-draw team-links
              @open="openMatch($event.id)" @open-team="openTeamEntry" @choose-day="selectedDay=$event" />
          </template>
        </section>
        <section v-else-if="tab==='classification'" id="public-position-classification-panel" role="tabpanel" aria-labelledby="public-position-classification-tab">
          <div class="public-section-controls" role="group" aria-label="Etapa de clasificación"><button v-for="item in [{key:'groups',label:'Grupos'},{key:'quarterfinals',label:'Cuartos'},{key:'quadrangular',label:'Finales'},{key:'general',label:'Tabla general'}]" :key="item.key" type="button" :aria-pressed="classificationTab===item.key" @click="classificationTab=item.key">{{ item.label }}</button></div>
          <template v-if="classificationTab==='groups'">
            <div class="public-section-controls minor" role="group" aria-label="Elegir grupo">
              <button v-for="group in ['A','B'] as const" :key="group" type="button" :aria-pressed="groupTab===group" @click="groupTab=group">Grupo {{ group }}</button>
            </div>
            <PublicStandingsTable :rows="groupStandingRows" :organization-id="organization?.id" public-draw @open-team="openTeamEntry" />
          </template>
          <PublicStandingsTable v-else-if="classificationTab==='general'" :rows="generalStandingRows" :organization-id="organization?.id" public-draw @open-team="openTeamEntry" />
          <template v-else-if="classificationTab==='quarterfinals'"><div v-for="game in allGames.filter(item=>item.stage==='quarterfinal')" :key="game.code" class="public-stage"><small>Llave {{ game.code.slice(2) }} · J{{ game.jornada_no }} · {{ gameDate(game) }}<template v-if="gameResult(game)?.status==='live'"> · En vivo</template></small><strong><PublicTeamLink :entry-id="gameTeam(game,'home')?.entry_id" :name="gameName(game,'home')" @open="openTeamEntry">{{ gameName(game,'home') }}</PublicTeamLink> <em>{{ result(game) }}</em> <PublicTeamLink :entry-id="gameTeam(game,'away')?.entry_id" :name="gameName(game,'away')" @open="openTeamEntry">{{ gameName(game,'away') }}</PublicTeamLink></strong><small v-if="results.get(game.code)?.homeGoals===results.get(game.code)?.awayGoals&&results.get(game.code)?.homePenalties!==results.get(game.code)?.awayPenalties">Penales {{ results.get(game.code)?.homePenalties }} : {{ results.get(game.code)?.awayPenalties }}</small><button v-if="matches.has(game.code)" type="button" :data-match-list-id="game.code" @click="openMatch(game.code)">Ver partido ›</button></div></template>
          <template v-else>
            <PublicStandingsTable :rows="finalStandingRows" :organization-id="organization?.id" public-draw @open-team="openTeamEntry" />
            <div v-for="game in allGames.filter(item=>item.stage==='quadrangular')" :key="game.code" class="public-stage"><small>{{ roundTitle(game.sporting_round) }} · J{{ game.jornada_no }} · {{ gameDate(game) }}<template v-if="gameResult(game)?.status==='live'"> · En vivo</template></small><strong><PublicTeamLink :entry-id="gameTeam(game,'home')?.entry_id" :name="gameName(game,'home')" @open="openTeamEntry">{{ gameName(game,'home') }}</PublicTeamLink> <em>{{ result(game) }}</em> <PublicTeamLink :entry-id="gameTeam(game,'away')?.entry_id" :name="gameName(game,'away')" @open="openTeamEntry">{{ gameName(game,'away') }}</PublicTeamLink></strong><button v-if="matches.has(game.code)" type="button" :data-match-list-id="game.code" @click="openMatch(game.code)">Ver partido ›</button></div><div v-if="competition?.titleExtra?.decision==='extra'" class="public-stage"><small>Partido extra</small><button v-if="competition.titleExtra.matchId" type="button" @click="openMatch(extraCode)">Ver partido ›</button><strong><PublicTeamLink :entry-id="competition.titleExtra.homeEntryId" :name="byEntry.get(competition.titleExtra.homeEntryId||'')?.team_name||'Equipo'" @open="openTeamEntry">{{ byEntry.get(competition.titleExtra.homeEntryId||'')?.team_name }}</PublicTeamLink> <em>{{ competition.titleExtra.score?`${competition.titleExtra.score.home} : ${competition.titleExtra.score.away}`:'–' }}</em> <PublicTeamLink :entry-id="competition.titleExtra.awayEntryId" :name="byEntry.get(competition.titleExtra.awayEntryId||'')?.team_name||'Equipo'" @open="openTeamEntry">{{ byEntry.get(competition.titleExtra.awayEntryId||'')?.team_name }}</PublicTeamLink></strong><small v-if="competition.titleExtra.score?.home===competition.titleExtra.score?.away&&competition.titleExtra.score?.homePenalties!==competition.titleExtra.score?.awayPenalties">Penales {{ competition.titleExtra.score?.homePenalties }} : {{ competition.titleExtra.score?.awayPenalties }}</small><strong v-if="competition?.titleExtra?.winnerEntryId">🏆 Campeón: {{ byEntry.get(competition.titleExtra.winnerEntryId)?.team_name }}</strong></div></template>
        </section>
        <section v-else-if="tab==='scorers'" id="public-position-scorers-panel" role="tabpanel" aria-labelledby="public-position-scorers-tab">
          <p v-if="!scorerRows.length" class="public-hint">Aún no hay goleadores publicados.</p>
          <PublicTeamList :items="scorerRows" :organization-id="organization?.id" public-draw @open-team="openTeamEntry" />
        </section>
        <section v-else-if="tab==='defense'" id="public-position-defense-panel" role="tabpanel" aria-labelledby="public-position-defense-tab">
          <p v-if="!defenseRows.length" class="public-hint">Aún no hay partidos oficiales.</p>
          <PublicTeamList :items="defenseRows" :organization-id="organization?.id" public-draw @open-team="openTeamEntry" />
        </section>
        <section v-else id="public-position-teams-panel" role="tabpanel" aria-labelledby="public-position-teams-tab">
          <p v-if="!teamRows.length" class="public-hint">Aún no hay equipos publicados.</p>
          <PublicTeamList :items="teamRows" :organization-id="organization?.id" public-draw @open-team="openTeamEntry" />
        </section>
      </main>
    </template>
    <PublicMatchDetails v-if="selectedMatchView" :key="selectedGame?.code" :title="selectedMatchView.title"
      :home="selectedMatchView.home" :away="selectedMatchView.away" :organization-id="organization?.id" public-draw
      :state="selectedMatchView.status" :score="selectedMatchView.score" :metadata="selectedMatchView.metadata" :shootout="selectedMatchView.shootout"
      :events="selectedMatch?.result?.events" :players="selectedMatch?.result?.players"
      :loading="!selectedMatch&&(matchLoading||(competitionLoading&&!competition))" :failed="matchFailed||(!selectedMatch&&!!error)"
      @back="closeDetail" @open-team="openTeamEntry" @retry="matchFailed?matchRetry++:competitionRetry++" />
    <section v-else-if="selectedTeam">
      <PublicTeamHeader :team="displayTeam(selectedTeam)" :organization-id="organization?.id" public-draw @back="closeDetail" />
      <PublicTeamTabs v-model="teamTab">
        <template #players><PublicTeamRoster v-if="organization&&current" :path="`/organizations/${organization.id}/draws/${current.category_id}/teams/${selectedTeam.entry_id}/players`" :revision="`${scope}:${resultsRevision}`" /></template>
        <template #matches><PublicTeamMatches :matches="teamMatches" :loading="competitionLoading" :error="error" @open="openMatch($event.id)" @open-team="openTeamEntry" @retry="competitionRetry++" /></template>
        <template #statistics>
          <PublicTeamStats :position="teamPosition" :totals="teamStanding?.totals ?? teamRecord" :tournament-goals="teamRecord"
            :scorers="teamTopScorers" :standings-href="publicSectionHref('clasificacion')" has-scorers-table
            :loading="competitionLoading" :error="error" @navigate="openStatsSection" @retry="competitionRetry++" />
        </template>
      </PublicTeamTabs>
    </section>
  </div>
</template>

<style scoped>
.public-hint,.public-error{padding:14px 0;color:#587066;font-size:.78rem}
.public-error{color:#a82c31}
.public-error button{min-height:44px}
.public-stage{padding:12px 0;border-top:1px solid #e5ede8}
.public-stage small{display:block;color:#23714e;font-size:.67rem;font-weight:750}
.public-stage strong{display:block;margin-top:5px;font-size:.78rem}
.public-stage em{margin:0 5px;color:#697e72;font-style:normal;font-size:.7rem}
.public-stage button{min-height:44px;border:0;background:#fff;color:#08714c;font:inherit;font-size:.72rem;font-weight:750}
</style>
