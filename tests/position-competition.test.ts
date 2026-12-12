import test from 'node:test';
import assert from 'node:assert/strict';
import { derivePositionCompetition, positionBlueprintSchema, rankStandings, type PositionGame, type PositionResult, type RankedMatch, type Tiebreaker } from '@torneos/shared';
import { fcfsPositionPlan } from '../scripts/fcfs-position-plan.ts';

const tiebreakers: Tiebreaker[] = ['head_to_head_result_two_teams','wins_two_teams','goal_difference_by_tie_size','group_goals_for','goal_average_nearest_one','manual_draw'];

function ranked(homeTeamId:string,awayTeamId:string,homeGoals:number,awayGoals:number):RankedMatch {
  return {homeTeamId,awayTeamId,status:'official',homeGoals,awayGoals,
    homePoints:homeGoals>awayGoals?2:homeGoals===awayGoals?1:0,awayPoints:awayGoals>homeGoals?2:awayGoals===homeGoals?1:0,
    homeYellowCards:0,awayYellowCards:0,homeRedCards:0,awayRedCards:0};
}

test('dos equipos se ordenan por resultado directo, victorias y diferencia total en ese orden',()=>{
  const order=(matches:RankedMatch[])=>rankStandings(['B','A'],matches,tiebreakers,new Map(),{includeExternalOpponents:true}).groups.map(group=>group.teamIds);
  assert.deepEqual(order([ranked('A','B',1,0),ranked('A','X',0,6),ranked('B','Y',5,0)]),[['A'],['B']]);
  assert.deepEqual(order([ranked('A','X',1,0),ranked('A','Y',0,12),ranked('B','X',5,5),ranked('B','Y',5,5)]),[['A'],['B']]);
  assert.deepEqual(order([ranked('A','B',1,1),ranked('A','X',4,0),ranked('B','Y',1,0)]),[['A'],['B']]);
});

test('tres equipos usan la diferencia entre sí y el subempate sigue con goles del grupo',()=>{
  const rank=(matches:RankedMatch[])=>rankStandings(['A','B','C'],matches,tiebreakers,new Map(),{includeExternalOpponents:true});
  const triples=[ranked('A','B',1,0),ranked('B','C',4,0),ranked('C','A',2,0),ranked('A','X',9,0),
    ranked('B','Y',0,0),ranked('B','Z',0,0),ranked('C','W',7,7),ranked('C','V',0,0)];
  assert.deepEqual(rank(triples).groups.map(group=>group.teamIds),[['B'],['A'],['C']]);
  const pair=[ranked('A','B',2,0),ranked('B','C',4,0),ranked('A','C',0,0),ranked('A','X',0,0),
    ranked('B','X',1,0),ranked('C','Y',1,0),ranked('C','Z',0,0)];
  assert.deepEqual(rank(pair).groups.map(group=>group.teamIds),[['B'],['A'],['C']]);
});

test('los goles interseriales cuentan en el saldo total y se distinguen de los goles dentro del grupo',()=>{
  const matches=[ranked('A','B',1,1),ranked('A','C',3,2),ranked('B','C',2,1),ranked('A','X',0,1),ranked('B','Y',7,8)];
  const table=rankStandings(['A','B','C'],matches,tiebreakers,new Map(),{includeExternalOpponents:true});
  assert.deepEqual(table.groups.map(group=>group.teamIds),[['A'],['B'],['C']]);
  assert.deepEqual(table.totals.slice(0,2).map(row=>[row.goalsFor,row.goalDifference]),[[4,0],[10,0]]);
});

test('gol average usa la distancia exacta a uno y los cocientes indefinidos quedan sin prioridad',()=>{
  const play=(left:number[],right:number[])=>rankStandings(['A','B'],[ranked('A','X',left[0],left[1]),ranked('B','Y',right[0],right[1])],
    ['goal_average_nearest_one','manual_draw'],new Map(),{includeExternalOpponents:true}).groups;
  assert.deepEqual(play([7,6],[8,7]).map(group=>group.teamIds),[['B'],['A']]);
  assert.deepEqual(play([1,2],[4,5]).map(group=>group.teamIds),[['B'],['A']]);
  assert.deepEqual(play([4,0],[7,6]).map(group=>group.teamIds),[['B'],['A']]);
  assert.deepEqual(play([2,1],[4,2]),[{position:1,teamIds:['A','B'],unresolved:true}]);
  assert.deepEqual(play([0,0],[0,0]),[{position:1,teamIds:['A','B'],unresolved:true}]);
});

test('Copa Caacupé: cada equipo juega una sola vez por jornada programada',()=>{
  const scheduled=fcfsPositionPlan.games.filter(game=>game.stage==='groups'&&game.jornadaNo!==null);
  const byDay=new Map<number,string[]>();
  for(const game of scheduled){const day=game.jornadaNo!;byDay.set(day,[...(byDay.get(day)||[]),game.homeRef,game.awayRef]);}
  for(const [day,teams] of byDay)assert.equal(new Set(teams).size,teams.length,`Jornada ${day}: equipo repetido`);
  assert.deepEqual(scheduled.filter(game=>game.jornadaNo===6).map(game=>[game.homeRef,game.awayRef]),[['A3','B3'],['A5','A1'],['A4','B4']]);
  assert.deepEqual(scheduled.filter(game=>game.jornadaNo===7).map(game=>[game.homeRef,game.awayRef]),[['A2','A3'],['B5','B1'],['B2','B3']]);
});

test('una jornada del cuadrangular puede conservar su número con la fecha por confirmar',()=>{
  const games=fcfsPositionPlan.games.map(game=>game.jornadaNo===13?{...game,plannedDate:null}:game);
  const plan=positionBlueprintSchema.parse({...fcfsPositionPlan,games});
  assert.deepEqual(plan.games.filter(game=>game.jornadaNo===13).map(game=>game.plannedDate),[null,null]);
  const invalid=games.map(game=>game.code==='G06'?{...game,plannedDate:null}:game);
  assert.equal(positionBlueprintSchema.safeParse({...fcfsPositionPlan,games:invalid}).success,false);
});

test('la general puede ordenar por puntos y diferencia mientras los grupos usan el reglamento de cuartos',()=>{
  const slots=new Map(['A1','A2','B1','B2'].map(id=>[id,id]));
  const games:PositionGame[]=[{code:'G01',stage:'groups',homeRef:'A1',awayRef:'A2'},
    {code:'G02',stage:'groups',homeRef:'A1',awayRef:'B1'},{code:'G03',stage:'groups',homeRef:'A2',awayRef:'B2'}];
  const results:PositionResult[]=games.map((game,index)=>({code:game.code,homeEntryId:game.homeRef,awayEntryId:game.awayRef,
    homeGoals:[1,0,5][index],awayGoals:[0,4,0][index],homePenalties:0,awayPenalties:0}));
  const config={points:{win:2,draw:1,loss:0},advanced:{tiebreakers,generalTableTiebreak:'goal_difference'}} as Parameters<typeof derivePositionCompetition>[3];
  const state=derivePositionCompetition(slots,games,results,config,{general:new Map([[1,['B1','A2']]])});
  assert.deepEqual(state.groupA.groups.map(group=>group.teamIds),[['A1'],['A2']]);
  assert.deepEqual(state.general.groups.slice(0,2),[
    {position:1,teamIds:['A2','B1'],unresolved:true},{position:3,teamIds:['A1'],unresolved:false},
  ]);
});

test('el mismo formato admite seis equipos por grupo sin depender de la Copa',()=>{
  const size=6;
  const otherSlots=new Map(Array.from({length:size*2},(_,index)=>[`${index<size?'A':'B'}${index%size+1}`,`${index<size?'A':'B'}${index%size+1}`] as const));
  const otherGames:PositionGame[]=[];
  const otherResults:PositionResult[]=[];
  const append=(homeRef:string,awayRef:string)=>{
    const code=`G${String(otherGames.length+1).padStart(2,'0')}`;
    otherGames.push({code,stage:'groups',homeRef,awayRef});
    otherResults.push({code,homeEntryId:homeRef,awayEntryId:awayRef,homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0});
  };
  for(const group of ['A','B'])for(let left=1;left<=size;left++)for(let right=left+1;right<=size;right++)append(`${group}${left}`,`${group}${right}`);
  for(let position=1;position<=size;position++)append(`A${position}`,`B${position}`);
  for(const [code,homeRef,awayRef] of [['MM1','1A','4B'],['MM2','1B','4A'],['MM3','2A','3B'],['MM4','2B','3A']])otherGames.push({code,stage:'quarterfinal',homeRef,awayRef});
  for(const [code,homeRef,awayRef] of [['Q1','S1','S4'],['Q2','S2','S3'],['Q3','S1','S3'],['Q4','S2','S4'],['Q5','S1','S2'],['Q6','S3','S4']])otherGames.push({code,stage:'quadrangular',homeRef,awayRef});
  const otherRules={points:{win:2,draw:1,loss:0},advanced:{tiebreakers:['wins','goal_difference','goals_for','manual_draw']}} as Parameters<typeof derivePositionCompetition>[3];
  const state=derivePositionCompetition(otherSlots,otherGames,otherResults,otherRules,{},size);
  assert.equal(state.official.groups,36);
  assert.equal(state.official.expectedGroups,36);
  assert.equal(state.groupA.totals.find(row=>row.teamId==='A1')?.played,6);
  assert.equal(state.groupB.totals.find(row=>row.teamId==='B1')?.played,6);
  assert.equal(state.blocked,'quarterfinal_results');
  const blueprint={name:'Otra Copa',groupSize:size,opening:{firstJornada:1,secondJornada:2,firstDate:'2027-01-01',secondDate:'2027-01-02'},extraReservedDate:null,games:otherGames.map((game,index)=>({...game,sportingRound:index>=size*(size-1)&&index<size*size?'F1':'F2',jornadaNo:null,plannedDate:null}))};
  assert.equal(positionBlueprintSchema.safeParse(blueprint).success,true);
  assert.equal(positionBlueprintSchema.safeParse({...blueprint,groupSize:5}).success,false);
});

const slots=new Map(Array.from({length:10},(_,index)=>[`${index<5?'A':'B'}${index%5+1}`,`${index<5?'A':'B'}${index%5+1}`] as const));
const games:PositionGame[]=[];
const results:PositionResult[]=[];
for(const group of ['A','B'])for(let left=1;left<=5;left++)for(let right=left+1;right<=5;right++){
  const code=`G${String(games.length+1).padStart(2,'0')}`;
  games.push({code,stage:'groups',homeRef:`${group}${left}`,awayRef:`${group}${right}`});
  results.push({code,homeEntryId:`${group}${left}`,awayEntryId:`${group}${right}`,homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0});
}
for(let position=1;position<=5;position++){
  const code=`G${String(games.length+1).padStart(2,'0')}`;
  games.push({code,stage:'groups',homeRef:`A${position}`,awayRef:`B${position}`});
  results.push({code,homeEntryId:`A${position}`,awayEntryId:`B${position}`,homeGoals:position===2?2:1,awayGoals:0,homePenalties:0,awayPenalties:0});
}
for(const [code,homeRef,awayRef] of [['MM1','1A','4B'],['MM2','1B','4A'],['MM3','2A','3B'],['MM4','2B','3A']])games.push({code,stage:'quarterfinal',homeRef,awayRef});
for(const [code,homeRef,awayRef] of [['Q1','S1','S4'],['Q2','S2','S3'],['Q3','S1','S3'],['Q4','S2','S4'],['Q5','S1','S2'],['Q6','S3','S4']])games.push({code,stage:'quadrangular',homeRef,awayRef});
const rules={points:{win:2,draw:1,loss:0},advanced:{tiebreakers:['wins','goal_difference','goals_for','manual_draw']}} as Parameters<typeof derivePositionCompetition>[3];

test('interserial cuenta para ambos grupos y solo los ganadores de cuartos reciben semilla',()=>{
  const first=derivePositionCompetition(slots,games,results,rules);
  assert.equal(first.official.groups,25);
  assert.equal(first.groupA.totals.find(team=>team.teamId==='A1')?.played,5);
  assert.equal(first.groupB.totals.find(team=>team.teamId==='B1')?.played,5);
  assert.equal(first.general.totals.find(team=>team.teamId==='A1')?.played,5);
  assert.equal(first.participants.MM1.homeEntryId,'A1');
  assert.equal(first.participants.MM1.awayEntryId,'B4');
  assert.equal(first.blocked,'quarterfinal_results');
  const quarterResults:PositionResult[]=[
    {code:'MM1',homeEntryId:'A1',awayEntryId:'B4',homeGoals:0,awayGoals:1,homePenalties:0,awayPenalties:0},
    {code:'MM2',homeEntryId:'B1',awayEntryId:'A4',homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0},
    {code:'MM3',homeEntryId:'A2',awayEntryId:'B3',homeGoals:0,awayGoals:0,homePenalties:4,awayPenalties:3},
    {code:'MM4',homeEntryId:'B2',awayEntryId:'A3',homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0},
  ];
  const progressed=derivePositionCompetition(slots,games,[...results,...quarterResults],rules);
  assert.equal(progressed.blocked,'quadrangular_results');
  assert.deepEqual(progressed.quarterfinalWinners,['B4','B1','A2','B2']);
  assert.deepEqual(progressed.seeds,['A2','B1','B2','B4']);
  assert.equal(progressed.seeds.includes('A1'),false);
  assert.deepEqual(progressed.participants.Q1,{homeEntryId:'A2',awayEntryId:'B4'});
  assert.deepEqual(progressed.participants.Q2,{homeEntryId:'B1',awayEntryId:'B2'});
});

test('un empate total espera órdenes manuales de grupos y general sin inventar posiciones',()=>{
  const drawn=results.map(result=>({...result,homeGoals:0,awayGoals:0}));
  const raw=derivePositionCompetition(slots,games,drawn,rules);
  assert.equal(raw.blocked,'group_tiebreak');
  assert.equal(raw.groupA.groups[0].unresolved,true);
  const groupOrders={A:new Map([[1,['A1','A2','A3','A4','A5']]]),B:new Map([[1,['B1','B2','B3','B4','B5']]])};
  const grouped=derivePositionCompetition(slots,games,drawn,rules,groupOrders);
  assert.equal(grouped.blocked,'quarterfinal_results');
  assert.deepEqual(grouped.participants.MM1,{homeEntryId:'A1',awayEntryId:'B4'});
  const quarterResults:PositionResult[]=[
    {code:'MM1',homeEntryId:'A1',awayEntryId:'B4',homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0},
    {code:'MM2',homeEntryId:'B1',awayEntryId:'A4',homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0},
    {code:'MM3',homeEntryId:'A2',awayEntryId:'B3',homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0},
    {code:'MM4',homeEntryId:'B2',awayEntryId:'A3',homeGoals:1,awayGoals:0,homePenalties:0,awayPenalties:0},
  ];
  const waiting=derivePositionCompetition(slots,games,[...drawn,...quarterResults],rules,groupOrders);
  assert.equal(waiting.blocked,'general_tiebreak');
  const generalOrder=['A2','B1','B2','A1','A3','A4','A5','B3','B4','B5'];
  const resolved=derivePositionCompetition(slots,games,[...drawn,...quarterResults],rules,{...groupOrders,general:new Map([[1,generalOrder]])});
  assert.deepEqual(resolved.seeds,['A2','B1','B2','A1']);
  assert.deepEqual(resolved.participants.Q1,{homeEntryId:'A2',awayEntryId:'A1'});
  const invalid=derivePositionCompetition(slots,games,[...drawn,...quarterResults],rules,{...groupOrders,general:new Map([[1,['A2','A2']]])});
  assert.equal(invalid.blocked,'general_tiebreak');
});
