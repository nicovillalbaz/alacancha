import { z } from 'zod';
export { isPublicSection, publicSectionLabels, publicSectionMetadata, type PublicSection, type PublicVisitReport } from './public-sections.ts';
import { tiebreakerNames } from './standings.ts';
export { compareGoalAverage, rankStandings, tiebreakerNames, type RankedMatch, type StandingTotals, type StandingGroup, type Tiebreaker } from './standings.ts';
export { derivePositionCompetition, type PositionCompetition, type PositionCompetitionView, type PositionGame, type PositionManualOrders, type PositionResult } from './position-competition.ts';
export { roundRobin, drawGroups, knockoutBracket, type GeneratedRound, type FixturePair, type BracketSlotPlan } from './fixture.ts';
export { knockoutRoundName, previewCompetitionBracket, type PlannedRound, type PlannedTie } from './competition.ts';
export { projectMatchJournal, type MatchJournalEvent, type MatchEventKind } from './match.ts';
export { deriveOfficialStatistics, type OfficialStatMatch, type StatEntry, type PlayerStat, type TableStat } from './statistics.ts';

export const accessStates = ['pending', 'active', 'suspended', 'blocked'] as const;
export type AccessState = typeof accessStates[number];
export const accessLabels: Record<AccessState, string> = { pending: 'Pendiente', active: 'Activo', suspended: 'Suspendido', blocked: 'Bloqueado' };
export const roles = ['tournament_admin', 'team_admin', 'operator'] as const;
export const matchPeriodCodes = ['PT','ST','TE','P4','P5','P6'] as const;
export const matchEventSchema = z.object({ clientEventId: z.uuid(), kind: z.enum(['goal','penalty','penalty_miss','own_goal','yellow','second_yellow','red','custom_card','substitution','incident','shootout_goal','shootout_miss']), teamEntryId: z.uuid(), registrationId: z.uuid().nullable(), cardCode: z.string().regex(/^[a-z][a-z0-9_]{1,29}$/).nullable().optional(), relatedRegistrationId: z.uuid().nullable().optional(), incidentNote: z.string().trim().min(3).max(500).nullable().optional(), windowNo: z.number().int().min(1).max(20).nullable().optional(), period: z.enum(matchPeriodCodes).nullable(), minute: z.number().int().min(0).max(200).nullable(), replacesEventId: z.uuid().optional() }).strict();
export type MatchEventInput = z.infer<typeof matchEventSchema>;
export const matchEventVoidSchema = z.object({ clientEventId: z.uuid(), reason: z.string().trim().min(3).max(300) }).strict();
export interface MatchCaptureView { matchId: string; status: 'capturing' | 'submitted' | 'official'; revision: number; live: boolean; warnings?: string[]; home: { entryId: string; teamId: string; name: string; color: string; hasShield: boolean; canAddPlayer: boolean; players: Array<{ registrationId: string; name: string; shirtNumber: number | null; selectable?: boolean }> }; away: { entryId: string; teamId: string; name: string; color: string; hasShield: boolean; canAddPlayer: boolean; players: Array<{ registrationId: string; name: string; shirtNumber: number | null; selectable?: boolean }> }; score: { home: number; away: number }; shootout: { home: number; away: number }; unattributedGoals: number; submissionId: string | null; approvalId: string | null; allowedKinds: import('./match.ts').MatchEventKind[]; customCards: Array<{code:string;label:string;color:string;suspensionMatches:number}>; substitutionNeedsWindow:boolean; events: import('./match.ts').MatchJournalEvent[]; periods: string[] }
export type PublicMatchStatus = 'official' | 'provisional' | 'live';
export type MatchScore = {home:number;away:number};
export type PublicLiveScore = {matchId:string;tournamentId:string;revision:number;score:MatchScore;shootout:MatchScore};
export const roleLabels: Record<typeof roles[number], string> = { tournament_admin: 'Administrador de torneo', team_admin: 'Administrador de equipo', operator: 'Planillero' };
export const passwordSchema = z.string().min(12, 'Usá al menos 12 caracteres.').max(128, 'La contraseña es demasiado larga.');
export const loginSchema = z.object({ username: z.string().trim().min(3).max(160), password: z.string().min(1).max(128) }).strict();
export const organizationSchema = z.object({ name: z.string().trim().min(3).max(120), administratorName: z.string().trim().min(2).max(120), username: z.string().trim().min(3).max(160), requestId: z.uuid() }).strict();
export const accessSchema = z.object({ status: z.enum(accessStates), reason: z.string().trim().min(3, 'Escribí el motivo del cambio.').max(300), version: z.number().int().positive() }).strict();
export const brandSchema = z.object({ name: z.string().trim().min(3).max(120), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/), version: z.number().int().positive() }).strict();
export const tokenSchema = z.object({ token: z.string().min(32).max(128) }).strict();
export const acceptSchema = z.object({ token: z.string().min(32).max(128), password: passwordSchema.optional() }).strict();
export interface OrganizationSummary { id: string; name: string; status: AccessState; accent: string; version: number; logo_id: string | null }
export interface MembershipSummary { id: string; organization_id: string; organization_name: string; organization_status: AccessState; status: AccessState; role: typeof roles[number]; version: number }
export interface CurrentUser { id: string; name: string; username: string; platformAdmin: boolean; organizationId: string | null; memberships: MembershipSummary[]; csrfToken: string }

export const rulePresets = ['F5','F6','F7','F8','F9','F11','futsal','personalizado'] as const;
export const substitutionsSchema = z.object({
  mode: z.enum(['none', 'limited', 'unlimited']),
  maxChanges: z.number().int().min(0).max(100).nullable(),
  maxWindows: z.number().int().min(1).max(20).nullable(),
  reentry: z.boolean(),
}).strict().superRefine((changes, context) => {
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  if (changes.mode === 'none' && (changes.maxChanges !== 0 || changes.maxWindows !== null || changes.reentry)) issue('Sin cambios exige cupos cero, sin ventanas ni reingreso.');
  if (changes.mode === 'limited' && (changes.maxChanges === null || changes.maxChanges < 1)) issue('Indicá al menos un cambio permitido.');
  if (changes.mode === 'unlimited' && changes.maxChanges !== null) issue('Los cambios ilimitados no llevan un máximo de cambios.');
  if (changes.mode === 'limited' && changes.maxWindows !== null && changes.maxChanges !== null && changes.maxWindows > changes.maxChanges) issue('Las ventanas no pueden superar la cantidad de cambios.');
});
export const calendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Ingresá una fecha válida.');
export const eligibilitySchema = z.object({
  age: z.object({
    minYears: z.number().int().min(0).max(120).nullable(),
    maxYears: z.number().int().min(0).max(120).nullable(),
    reference: z.enum(['match_date', 'fixed_date']),
    fixedDate: calendarDateSchema.nullable(),
  }).strict().nullable(),
  requiredDocuments: z.array(z.string().trim().min(2).max(80)).max(12),
  registrationWindow: z.object({ opensOn: calendarDateSchema, closesOn: calendarDateSchema }).strict().nullable().optional(),
  transferProof: z.object({ requiredFor: z.enum(['none', 'external', 'all']), label: z.string().trim().min(2).max(80) }).strict().optional(),
  registrationFields: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/), label: z.string().trim().min(2).max(80) }).strict()).max(8).optional(),
}).strict().superRefine((eligibility, context) => {
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  const age = eligibility.age;
  if (age && age.minYears !== null && age.maxYears !== null && age.minYears > age.maxYears) issue('La edad mínima no puede superar la máxima.');
  if (age?.reference === 'match_date' && age.fixedDate !== null) issue('La edad por fecha de partido no lleva fecha de corte fija.');
  if (new Set(eligibility.requiredDocuments.map((label) => label.toLocaleLowerCase('es'))).size !== eligibility.requiredDocuments.length) issue('No repitas documentos obligatorios.');
  if (eligibility.registrationWindow && eligibility.registrationWindow.opensOn > eligibility.registrationWindow.closesOn) issue('La ventana de inscripción termina antes de comenzar.');
  if (new Set((eligibility.registrationFields || []).map((field) => field.key)).size !== (eligibility.registrationFields || []).length) issue('No repitas campos de inscripción.');
});
export const tiebreakerLabels: Record<typeof tiebreakerNames[number], string> = {
  head_to_head_points: 'Puntos entre sí', head_to_head_wins: 'Victorias entre sí', head_to_head_goal_difference: 'Diferencia de goles entre sí',
  head_to_head_goals_for: 'Goles a favor entre sí', head_to_head_goals_against: 'Goles en contra entre sí',
  wins: 'Victorias totales', goal_difference: 'Diferencia de goles total', goals_for: 'Goles a favor totales', goals_against: 'Goles en contra totales',
  yellow_cards: 'Menos amarillas', red_cards: 'Menos rojas', manual_draw: 'Sorteo documentado',
  head_to_head_result_two_teams: 'Resultado directo si empatan dos', wins_two_teams: 'Victorias totales si empatan dos',
  goal_difference_by_tie_size: 'Diferencia total si empatan dos y entre sí si empatan tres o más',
  group_goals_for: 'Goles a favor dentro del grupo', goal_average_nearest_one: 'Gol average más cercano a 1',
};
export const advancedRulesSchema = z.object({
  tiebreakers: z.array(z.enum(tiebreakerNames)).min(1).max(tiebreakerNames.length),
  titleTiebreakResolution: z.enum(['table', 'extra_match']).optional(),
  generalTableTiebreak: z.enum(['same_as_groups', 'goal_difference']).optional(),
  discipline: z.object({
    yellowCards: z.boolean(),
    redCards: z.boolean(),
    secondYellowRed: z.boolean(),
    yellowAccumulation: z.number().int().min(1).max(20).nullable(),
    redReviewRequired: z.boolean(),
    customCards: z.array(z.object({ code: z.string().regex(/^[a-z][a-z0-9_]{1,29}$/), label: z.string().trim().min(2).max(40), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), suspensionMatches: z.number().int().min(0).max(50) }).strict()).max(8).optional(),
  }).strict(),
  walkover: z.object({
    enabled: z.boolean(),
    winnerGoals: z.number().int().min(0).max(30).nullable(),
    loserGoals: z.number().int().min(0).max(30).nullable(),
    winnerPoints: z.number().int().min(0).max(10).nullable(),
    loserPoints: z.number().int().min(0).max(10).nullable(),
  }).strict(),
}).strict().superRefine((rules, context) => {
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  if (new Set(rules.tiebreakers).size !== rules.tiebreakers.length) issue('No repitas criterios de desempate.');
  const drawIndex = rules.tiebreakers.indexOf('manual_draw');
  if (drawIndex >= 0 && drawIndex !== rules.tiebreakers.length - 1) issue('El sorteo documentado debe quedar al final.');
  const cards = rules.discipline;
  if (!cards.yellowCards && (cards.secondYellowRed || cards.yellowAccumulation !== null)) issue('Las amarillas desactivadas no pueden acumularse ni producir segunda amarilla.');
  if (!cards.redCards && (cards.secondYellowRed || cards.redReviewRequired)) issue('Las rojas desactivadas no pueden tener revisión ni segunda amarilla.');
  if (new Set((cards.customCards || []).map((card) => card.code)).size !== (cards.customCards || []).length) issue('No repitas códigos de tarjeta.');
  const walkover = rules.walkover;
  if (!walkover.enabled && [walkover.winnerGoals, walkover.loserGoals, walkover.winnerPoints, walkover.loserPoints].some((value) => value !== null)) issue('El walkover desactivado no lleva marcador ni puntos.');
  if (walkover.enabled && (walkover.winnerGoals === null || walkover.loserGoals === null || walkover.winnerGoals <= walkover.loserGoals)) issue('El marcador adjudicado debe tener más goles para el ganador.');
});
export const positionBlueprintSchema = z.object({
  name: z.string().trim().min(3).max(120),
  groupSize: z.number().int().min(4).max(8).default(5),
  opening: z.object({ firstJornada: z.number().int().min(1).max(999), secondJornada: z.number().int().min(1).max(999), firstDate: calendarDateSchema, secondDate: calendarDateSchema }).strict(),
  extraReservedDate: calendarDateSchema.nullable(),
  games: z.array(z.object({
    code: z.string().regex(/^(G\d{2}|MM[1-4]|Q[1-6])$/),
    stage: z.enum(['groups','quarterfinal','quadrangular']),
    sportingRound: z.string().trim().min(2).max(30),
    jornadaNo: z.number().int().min(1).max(999).nullable(),
    plannedDate: calendarDateSchema.nullable(),
    homeRef: z.string().regex(/^([AB][1-8]|[1-4][AB]|S[1-4])$/),
    awayRef: z.string().regex(/^([AB][1-8]|[1-4][AB]|S[1-4])$/),
  }).strict()).min(1).max(200),
}).strict().superRefine((plan, context) => {
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  if (plan.opening.firstJornada === plan.opening.secondJornada || plan.opening.firstDate >= plan.opening.secondDate) issue('Las dos jornadas de apertura deben ser distintas y estar en orden.');
  if (new Set(plan.games.map(game => game.code)).size !== plan.games.length) issue('Cada partido del plan necesita un código único.');
  if (plan.games.some(game => (game.jornadaNo === null && game.plannedDate !== null) ||
    (game.stage === 'groups' && game.jornadaNo !== null && game.plannedDate === null) || game.homeRef === game.awayRef)) {
    issue('Revisá fecha, jornada y rivales de cada cruce.');
  }
  if (plan.games.some(game => [game.homeRef,game.awayRef].some(ref => /^[AB][1-8]$/.test(ref) && Number(ref[1]) > plan.groupSize))) issue('El cruce usa una posición fuera del tamaño de los grupos.');
  if (plan.games.filter(game => game.stage === 'groups').length !== plan.groupSize ** 2 || plan.games.filter(game => game.stage === 'quarterfinal').length !== 4 || plan.games.filter(game => game.stage === 'quadrangular').length !== 6) issue('El formato requiere todos los cruces de grupos, cuatro cuartos y seis cruces del cuadrangular.');
  const pair = (left:string,right:string) => [left,right].sort().join(':');
  const expectedGroupPairs = new Set<string>();
  for(const group of ['A','B']) for(let left=1;left<=plan.groupSize;left++) for(let right=left+1;right<=plan.groupSize;right++) expectedGroupPairs.add(pair(`${group}${left}`,`${group}${right}`));
  for(let position=1;position<=plan.groupSize;position++) expectedGroupPairs.add(pair(`A${position}`,`B${position}`));
  const actualGroupPairs=plan.games.filter(game=>game.stage==='groups').map(game=>pair(game.homeRef,game.awayRef));
  if(actualGroupPairs.length!==expectedGroupPairs.size||new Set(actualGroupPairs).size!==expectedGroupPairs.size||actualGroupPairs.some(value=>!expectedGroupPairs.has(value))) issue('Cada equipo debe jugar una vez contra los de su grupo y su par interserial.');
  if(plan.games.filter(game=>game.stage==='groups'&&game.sportingRound==='F1').length!==plan.groupSize) issue('La primera fecha deportiva debe incluir un cruce por cada posición del grupo.');
  const openingRefs=plan.games.filter(game=>game.stage==='groups'&&game.sportingRound==='F1').flatMap(game=>[game.homeRef,game.awayRef]);
  if(openingRefs.length!==plan.groupSize*2||new Set(openingRefs).size!==plan.groupSize*2) issue('Cada equipo debe jugar una sola vez en la primera fecha deportiva.');
  const quarterRefs=plan.games.filter(game=>game.stage==='quarterfinal').flatMap(game=>[game.homeRef,game.awayRef]);
  if(quarterRefs.length!==8||new Set(quarterRefs).size!==8||quarterRefs.some(ref=>!/^[1-4][AB]$/.test(ref))) issue('Cada uno de los ocho clasificados debe disputar un solo cuarto de final.');
  const expectedFinalPairs=new Set<string>();
  for(let left=1;left<=4;left++)for(let right=left+1;right<=4;right++)expectedFinalPairs.add(pair(`S${left}`,`S${right}`));
  const finalPairs=plan.games.filter(game=>game.stage==='quadrangular').map(game=>pair(game.homeRef,game.awayRef));
  if(finalPairs.length!==6||new Set(finalPairs).size!==6||finalPairs.some(value=>!expectedFinalPairs.has(value))) issue('Los cuatro ganadores deben disputar el cuadrangular completo.');
});
export type PositionBlueprintInput = z.infer<typeof positionBlueprintSchema>;
export interface PositionBlueprintView {
  blueprint: null | { id:string; name:string; revision:number; published_revision:number|null; group_size:number; opening_first_jornada:number; opening_second_jornada:number; opening_first_date:string; opening_second_date:string; extra_reserved_date:string|null };
  slots: Array<{ slot_code:string; entry_id:string|null; team_name:string|null; color:string|null }>;
  games: Array<{ code:string; stage:'groups'|'quarterfinal'|'quadrangular'; sporting_round:string; jornada_no:number|null; planned_date:string|null; home_ref:string; away_ref:string }>;
}

export const initialPhaseSchema = z.object({
  mode: z.enum(['league', 'groups', 'knockout']),
  legs: z.union([z.literal(1), z.literal(2)]),
  groupCount: z.number().int().min(2).max(32).nullable(),
}).strict().superRefine((phase, context) => {
  if ((phase.mode === 'groups') !== (phase.groupCount !== null)) context.addIssue({ code: 'custom', message: 'Solo la fase de grupos lleva cantidad de grupos.' });
});
export const competitionPlanSchema = z.object({
  qualification: z.discriminatedUnion('from', [
    z.object({ from: z.literal('direct'), entrants: z.number().int().min(2).max(256) }).strict(),
    z.object({ from: z.literal('league'), top: z.number().int().min(2).max(256) }).strict(),
    z.object({ from: z.literal('groups'), perGroup: z.number().int().min(1).max(16), bestRemaining: z.number().int().min(0).max(32) }).strict(),
  ]),
  bracketSize: z.number().int().min(2).max(256).refine((size) => (size & (size - 1)) === 0, 'El cuadro debe tener 2, 4, 8, 16, 32, 64, 128 o 256 plazas.'),
  repechage: z.boolean().optional(),
  rounds: z.array(z.object({ size: z.number().int().min(2).max(256), pairing: z.enum(['positions', 'draw']), legs: z.union([z.literal(1), z.literal(2)]), resolution: z.enum(['aggregate','match_points_penalties','match_points_third']).optional() }).strict()).min(1).max(8),
}).strict().superRefine((plan, context) => {
  const expected = Math.log2(plan.bracketSize);
  if (plan.rounds.length !== expected || plan.rounds.some((round, index) => round.size !== plan.bracketSize / (2 ** index))) context.addIssue({ code: 'custom', message: 'Configurá cada ronda del cuadro, desde la primera hasta la final.' });
  if(plan.rounds.some(round=>round.legs===1&&round.resolution&&round.resolution!=='aggregate'))context.addIssue({code:'custom',message:'El desempate por partidos requiere ida y vuelta.'});
  const count = plan.qualification.from === 'direct' ? plan.qualification.entrants : plan.qualification.from === 'league' ? plan.qualification.top : null;
  if (plan.repechage && count !== null && (count <= plan.bracketSize / 2 || count >= plan.bracketSize)) context.addIssue({ code: 'custom', message: 'El repechaje necesita participantes con descanso y participantes que jueguen la primera ronda.' });
});
export type CompetitionPlan = z.infer<typeof competitionPlanSchema>;
export const ruleSchema = z.object({
  initialPhase: initialPhaseSchema.nullable().default(null),
  competitionPlan: competitionPlanSchema.nullable().optional(),
  playersOnField: z.number().int().min(1).max(30),
  minimumToStart: z.number().int().min(1).max(30),
  minimumToContinue: z.number().int().min(1).max(30),
  maxMatchRoster: z.number().int().min(1).max(100),
  maxBenchPlayers: z.number().int().min(0).max(100),
  maxBenchStaff: z.number().int().min(0).max(50).default(0),
  lineupRoles: z.object({ goalkeeperRequired: z.boolean(), captainRequired: z.boolean() }).strict().default({ goalkeeperRequired: false, captainRequired: false }),
  maxRegisteredPlayers: z.number().int().min(1).max(500).nullable(),
  substitutions: substitutionsSchema.nullable().default(null),
  eligibility: eligibilitySchema.nullable().default(null),
  advanced: advancedRulesSchema.nullable().default(null),
  periods: z.array(z.object({ name: z.string().trim().min(2).max(40), minutes: z.number().int().min(1).max(120) }).strict()).min(1).max(6),
  points: z.object({ win: z.number().int().min(0).max(10), draw: z.number().int().min(0).max(10), loss: z.number().int().min(0).max(10) }).strict(),
}).strict().superRefine((rule, context) => {
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  if (rule.minimumToStart > rule.playersOnField) issue('El mínimo para iniciar no puede superar los jugadores en cancha.');
  if (rule.minimumToContinue > rule.minimumToStart) issue('El mínimo para continuar no puede superar el mínimo para iniciar.');
  if (rule.maxMatchRoster !== rule.playersOnField + rule.maxBenchPlayers) issue('El total de jugadores en planilla debe ser cancha más banca.');
  if (rule.maxRegisteredPlayers !== null && rule.maxRegisteredPlayers < rule.maxMatchRoster) issue('La nómina general no puede ser menor que el acta.');
  if (new Set(rule.periods.map((item) => item.name.toLocaleLowerCase('es'))).size !== rule.periods.length) issue('Cada período necesita un nombre distinto.');
  if (rule.competitionPlan) {
    const plan = rule.competitionPlan, phase = rule.initialPhase, source = plan.qualification;
    if (!phase || (phase.mode === 'knockout' ? source.from !== 'direct' : source.from !== phase.mode)) issue('La clasificación del cuadro debe partir de la fase inicial elegida.');
    const count = source.from === 'direct' ? source.entrants : source.from === 'league' ? source.top : (phase?.groupCount ?? 0) * source.perGroup + source.bestRemaining;
    if (count > plan.bracketSize) issue('Los clasificados no caben en el cuadro elegido.');
    if (count <= plan.bracketSize / 2) issue('El cuadro tiene demasiados descansos; elegí un tamaño menor.');
    if (source.from === 'groups' && phase?.groupCount !== null && phase?.groupCount !== undefined && source.bestRemaining > phase.groupCount) issue('No puede haber más mejores restantes que grupos.');
    if (source.from === 'direct' && plan.rounds[0]?.pairing !== 'draw' && !plan.repechage) issue('Una copa directa sin clasificación previa comienza por sorteo.');
  }
});
export type RuleConfig = z.infer<typeof ruleSchema>;
export const tournamentSetupSchema = z.object({
  requestId: z.uuid(),
  name: z.string().trim().min(3).max(120),
  timezone: z.string().trim().min(3).max(80),
  editionName: z.string().trim().min(2).max(100),
  categoryName: z.string().trim().min(2).max(100),
  preset: z.enum(rulePresets),
  teamLimit: z.number().int().min(2).max(256).nullable(),
  rules: ruleSchema,
  paymentRates: z.object({ yellowGuaranies: z.number().int().min(0).max(1000000000), redGuaranies: z.number().int().min(0).max(1000000000), customCardRates: z.record(z.string().regex(/^[a-z][a-z0-9_]{1,29}$/),z.number().int().min(0).max(1000000000)).optional() }).strict().optional(),
}).strict();
export const categoryAddSchema = z.object({
  requestId: z.uuid(),
  editionName: z.string().trim().min(2).max(100),
  categoryName: z.string().trim().min(2).max(100),
  preset: z.enum(rulePresets),
  teamLimit: z.number().int().min(2).max(256).nullable(),
  rules: ruleSchema,
}).strict();
export const ruleEditSchema = z.object({ rules: ruleSchema, expectedRevision: z.number().int().positive(), reason: z.string().trim().min(3).max(300) }).strict();
export const publishSchema = z.object({ reason: z.string().trim().min(3).max(300), expectedRevision: z.number().int().positive(), fixedFormatConfirmed:z.boolean().optional() }).strict();
export interface TournamentSummary { id: string; name: string; public_slug?: string | null; timezone: string; status: 'draft' | 'published'; has_emblem: boolean; has_announced_fixture?: boolean; has_position_blueprint?: boolean; edition_id: string; edition_name: string; category_id: string; category_name: string; preset: typeof rulePresets[number]; team_limit: number | null; rule_version: number; rule_revision: number; rule_status: 'draft' | 'published'; rules: RuleConfig }
export const teamCreateSchema = z.object({ requestId: z.uuid(), name: z.string().trim().min(2).max(120), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), categoryId: z.uuid() }).strict();
export const teamRenameSchema = z.object({ name: z.string().trim().min(2).max(120) }).strict();
export const teamEntrySchema = z.object({ categoryId: z.uuid() }).strict();
export const teamAdminSchema = z.object({ name: z.string().trim().min(2).max(120), username: z.string().trim().min(3).max(160) }).strict();
export const venueCreateSchema = z.object({ name: z.string().trim().min(2).max(120), city: z.string().trim().max(120).nullable() }).strict();
export const sponsorCreateSchema = z.object({ name: z.string().trim().min(2).max(120) }).strict();
export const sponsorPublicationSchema = z.object({ publicVisible: z.boolean(), reason: z.string().trim().min(3).max(300) }).strict();
export interface TournamentVenue { id: string; name: string; city: string | null; created_at: string }
export interface TournamentSponsor { id: string; name: string; public_visible: boolean; created_at: string }
export interface TournamentResources { venues: TournamentVenue[]; sponsors: TournamentSponsor[] }
export const teamPersonSchema = z.object({ name: z.string().trim().min(2).max(120), role: z.string().trim().min(2).max(80) }).strict();
export const teamPublicationSchema = z.object({ publicVisible: z.boolean(), reason: z.string().trim().min(3).max(300) }).strict();
export interface TeamSummary { id: string; name: string; color: string; has_shield: boolean; entry_id: string; category_id: string; category_name: string; edition_name: string; tournament_name: string; status: 'active' | 'withdrawn'; public_visible: boolean; commission: Array<{ id: string; name: string; title: string; status: 'proposed' | 'confirmed'; valid_from: string | null; valid_until: string | null; ended_at: string | null }>; staff: Array<{ id: string; name: string; role: string; status: 'proposed' | 'confirmed' }>; administrators: Array<{ id: string; name: string; username: string; status: AccessState; assignment: 'active' | 'revoked'; revoked_at: string | null }> }
export type TournamentEntry = Omit<TeamSummary,'commission'|'staff'|'administrators'>;
export const playerOriginSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('internal'), teamId: z.uuid(), city: z.string().trim().min(2).max(120), league: z.string().trim().min(2).max(120).nullable() }).strict(),
  z.object({ kind: z.literal('external'), teamName: z.string().trim().min(2).max(120), city: z.string().trim().min(2).max(120), league: z.string().trim().min(2).max(120).nullable() }).strict(),
  z.object({ kind: z.literal('none') }).strict(),
  z.object({ kind: z.literal('unknown') }).strict(),
]);
export const shirtNumberSchema = z.number().int().min(0).max(99).nullable().default(null);
export interface PublicRosterPlayer {
  name: string;
  shirtNumber: number | null;
  goals: number;
  yellowCards: number;
  redCards: number;
  customCards: Array<{label: string; color: string; count: number}>;
}
export interface PublicMatchPlayer {
  side: 'home' | 'away';
  name: string;
  shirtNumber: number | null;
  marks: Array<{kind: import('./match.ts').MatchEventKind; label: string; color?: string; count: number}>;
}
export const playerDraftSchema = z.object({
  givenNames: z.string().trim().min(2).max(120),
  familyNames: z.string().trim().min(2).max(120),
  documentKind: z.enum(['ci', 'passport', 'other']).nullable().default(null),
  documentNumber: z.string().trim().min(4).max(40).refine((value) => value.replace(/[\s.\-]/g, '').length >= 4, 'Ingresá un número de documento válido.').nullable().default(null),
  birthDate: calendarDateSchema.nullable().default(null),
  registrationNumber: z.string().trim().min(1).max(40).nullable().default(null),
  shirtNumber: shirtNumberSchema,
  origin: playerOriginSchema.default({ kind: 'unknown' }),
  details: z.record(z.string().regex(/^[a-z][a-z0-9_]{1,31}$/), z.string().trim().max(160)).default({}),
}).strict().refine((player) => Boolean(player.documentKind) === Boolean(player.documentNumber), 'Si cargás documento, indicá tipo y número.');
export type PlayerDraftInput = z.infer<typeof playerDraftSchema>;
export const playerImportPreviewSchema = z.object({ rows: z.array(playerDraftSchema).min(1).max(100) }).strict().superRefine((batch, context) => {
  const cards = batch.rows.flatMap((row) => row.registrationNumber ? [row.registrationNumber.toLocaleLowerCase('es')] : []);
  if (new Set(cards).size !== cards.length) context.addIssue({ code: 'custom', message: 'El archivo repite números de ficha.' });
  const documents = batch.rows.flatMap((row) => row.documentNumber ? [`${row.documentKind}:${row.documentNumber.replace(/[\s.\-]/g, '').toLocaleUpperCase('es')}`] : []);
  if (new Set(documents).size !== documents.length) context.addIssue({ code: 'custom', message: 'El archivo repite documentos.' });
});
export const playerImportCommitSchema = playerImportPreviewSchema.safeExtend({ previewToken: z.string().min(70).max(120), reason: z.string().trim().min(3).max(300) });
export interface PlayerImportBatch { id: string; status: 'imported' | 'reverted'; row_count: number; reason: string; created_at: string; reverted_at: string | null }
export const playerIdentityEditSchema = z.object({ givenNames: z.string().trim().min(2).max(120), familyNames: z.string().trim().min(2).max(120), birthDate: calendarDateSchema.nullable(), documentKind: z.enum(['ci','passport','other']).optional(), documentNumber: z.string().trim().min(4).max(40).optional(), expectedRevision: z.number().int().positive(), reason: z.string().trim().min(3).max(300) }).strict().refine((edit) => Boolean(edit.documentKind) === Boolean(edit.documentNumber), 'Si cargás documento, indicá tipo y número.');
export const playerReuseSchema = z.object({ playerId: z.uuid(), shirtNumber: shirtNumberSchema, registrationNumber: z.string().trim().min(1).max(40).nullable(), origin: playerOriginSchema, details: z.record(z.string().regex(/^[a-z][a-z0-9_]{1,31}$/), z.string().trim().max(160)).default({}), reason: z.string().trim().min(3).max(300) }).strict();
export interface PlayerIdentitySearch { id: string; given_names: string; family_names: string; document_kind: string | null; document_last_four: string | null; birth_date: string | null; revision: number }
export interface PlayerIdentityChange { id: string; revision: number; changed_fields: string[]; reason: string; changed_at: string; before: { givenNames: string; familyNames: string; birthDate: string | null; documentKind: string | null; documentLastFour: string | null }; after: { givenNames: string; familyNames: string; birthDate: string | null; documentKind: string | null; documentLastFour: string | null } }
export interface PlayerDraftSummary { id: string; player_id: string; entry_id: string; given_names: string; family_names: string; document_kind: 'ci' | 'passport' | 'other' | null; document_last_four: string | null; birth_date: string | null; identity_revision: number; registration_number: string | null; shirt_number: number | null; match_event_count?: number; details: Record<string,string>; origin_kind: 'internal' | 'external' | 'none' | 'unknown'; origin_team_name: string | null; origin_city: string | null; origin_league: string | null; status: 'draft' | 'submitted' | 'approved' | 'observed' | 'rejected'; revision: number }
export const goodFaithSubmitSchema = z.object({ registrationIds: z.array(z.uuid()).min(1).max(500).refine((ids) => new Set(ids).size === ids.length, 'No repitas jugadores.'), expectedVersion: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).strict();
export const goodFaithReviewSchema = z.object({ version: z.number().int().positive(), decision: z.enum(['approved','observed','rejected']), reason: z.string().trim().min(3).max(300) }).strict();
export interface GoodFaithVersion { id: string; entry_id: string; version: number; status: 'submitted' | 'approved' | 'observed' | 'rejected'; snapshot: Array<{ registrationId: string; playerId: string; givenNames: string; familyNames: string; birthDate: string | null; registrationNumber: string | null; originKind: string }>; submit_reason: string; submitted_at: string; review_reason: string | null; reviewed_at: string | null }
export const playerDocumentLabelSchema = z.string().trim().min(2).max(80);
export const playerEvidenceReviewSchema = z.object({ decision: z.enum(['approved','rejected']), reason: z.string().trim().min(3).max(300) }).strict();
export interface PlayerDocument { id: string; registration_id: string; label: string; content_type: string; byte_length: number; status: 'uploaded' | 'approved' | 'rejected'; uploaded_at: string; review_reason: string | null }
export const movementDeclareSchema = z.object({ kind: z.enum(['transfer','loan']), startsOn: calendarDateSchema, endsOn: calendarDateSchema.nullable(), reason: z.string().trim().min(3).max(300) }).strict().superRefine((movement, context) => {
  if (movement.kind === 'loan' && !movement.endsOn) context.addIssue({ code: 'custom', message: 'El préstamo necesita fecha de fin.' });
  if (movement.endsOn && movement.endsOn < movement.startsOn) context.addIssue({ code: 'custom', message: 'La fecha final no puede preceder al inicio.' });
});
export interface PlayerMovement { id: string; registration_id: string; kind: 'transfer' | 'loan'; starts_on: string; ends_on: string | null; status: 'declared' | 'approved' | 'rejected'; reason: string; review_reason: string | null }
export const restrictionCreateSchema = z.object({ startsOn: calendarDateSchema, endsOn: calendarDateSchema.nullable(), reason: z.string().trim().min(3).max(300) }).strict().superRefine((restriction, context) => {
  if (restriction.endsOn && restriction.endsOn < restriction.startsOn) context.addIssue({ code: 'custom', message: 'La fecha final no puede preceder al inicio.' });
});
export interface PlayerRestriction { id: string; registration_id: string; starts_on: string; ends_on: string | null; reason: string; lifted_at: string | null }
export interface EligibilityResult { status: 'allowed' | 'warning' | 'blocked'; reasons: string[]; asOf: string; registrationId: string }
export const draftMatchSchema = z.object({ homeEntryId: z.uuid(), awayEntryId: z.uuid(), matchDate: calendarDateSchema }).strict().refine((match) => match.homeEntryId !== match.awayEntryId, 'Elegí dos equipos distintos.');
export interface DraftMatch { id: string; category_id: string; home_entry_id: string; away_entry_id: string; match_date: string; home_name: string; away_name: string; status: 'draft'; acta_status: 'capturing'|'submitted'|'official'|null }
export interface FixturePhase { id: string; category_id: string; rule_version: number; mode: 'league' | 'groups' | 'knockout'; legs: 1 | 2; group_count: number | null; status: 'draft' | 'generated'; revision: number }
export interface FixtureRound { id: string; ordinal: number; leg: 1 | 2; group_no: number; matches: Array<{ id: string; home_entry_id: string; away_entry_id: string; home_name: string; away_name: string; match_date: string | null }>; byes: Array<{ entry_id: string; team_name: string }> }
export interface FixtureBracketSlot { id: string; round_id: string; stage: number; slot: number; home_entry_id: string | null; away_entry_id: string | null; home_source_id: string | null; away_source_id: string | null; match_id: string | null; return_match_id: string | null; decider_match_id?: string | null; home_name: string | null; away_name: string | null }
export interface FixtureOverview { phase: FixturePhase | null; rounds: FixtureRound[]; groups: Array<{ group_no: number; entry_id: string; team_name: string }>; bracket: FixtureBracketSlot[] }
export const matchdayCreateSchema = z.object({ ordinal: z.number().int().min(1).max(999) }).strict();
export const fixtureScheduleSchema = z.object({ matchdayId: z.uuid(), venueId: z.uuid(), courtLabel: z.string().trim().min(1).max(80), date: calendarDateSchema, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), durationMinutes: z.number().int().min(15).max(240), refereeId: z.uuid().nullable().optional(), refereeName: z.string().trim().max(120).nullable(), expectedRevision: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).strict();
export const matchdayPublishSchema = z.object({ expectedRevision: z.number().int().positive(), reason: z.string().trim().min(3).max(300) }).strict();
export interface MatchdaySummary { id: string; edition_id: string; ordinal: number; status: 'draft' | 'published'; revision: number; archivedAt?: string | null; matches: Array<{ id: string; category_id: string; fixture_phase_id: string | null; position_match: boolean; category_name: string; home_entry_id: string; away_entry_id: string; home_team_id: string; away_team_id: string; home_name: string; away_name: string; home_has_shield: boolean; away_has_shield: boolean; venue_name: string; venue_id: string | null; court_label: string; match_date: string; match_time: string; duration_minutes: number; referee_id: string | null; referee_name: string | null; schedule_revision: number; acta_status: 'capturing' | 'submitted' | 'official' | null; official_score?: { home: number; away: number } | null }>; archivedMatches?: MatchdaySummary['matches'] }
export const lineupPlayerSchema = z.object({ registrationId: z.uuid(), role: z.enum(['starter','bench']), goalkeeper: z.boolean(), captain: z.boolean(), shirtNumber: z.number().int().min(0).max(99).nullable().default(null) }).strict();
export const lineupSaveSchema = z.object({ players: z.array(lineupPlayerSchema).max(100), staffIds: z.array(z.uuid()).max(50), expectedVersion: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).strict().superRefine((lineup, context) => {
  if (new Set(lineup.players.map((player) => player.registrationId)).size !== lineup.players.length) context.addIssue({ code: 'custom', message: 'No repitas jugadores en la planilla.' });
  if (new Set(lineup.staffIds).size !== lineup.staffIds.length) context.addIssue({ code: 'custom', message: 'No repitas integrantes del cuerpo técnico.' });
  if (lineup.players.filter((player) => player.goalkeeper).length > 1 || lineup.players.filter((player) => player.captain).length > 1) context.addIssue({ code: 'custom', message: 'Elegí como máximo un arquero y un capitán.' });
  if (lineup.players.some((player) => player.role !== 'starter' && (player.goalkeeper || player.captain))) context.addIssue({ code: 'custom', message: 'Arquero y capitán deben ser titulares.' });
  const shirts = lineup.players.map((player) => player.shirtNumber).filter((number): number is number => number !== null);
  if (new Set(shirts).size !== shirts.length) context.addIssue({ code: 'custom', message: 'No repitas dorsales en esta planilla.' });
});
export const lineupTransitionSchema = z.object({ expectedVersion: z.number().int().positive(), reason: z.string().trim().min(3).max(300) }).strict();
export const lineupReviewSchema = lineupTransitionSchema.extend({ decision: z.enum(['approved','observed','rejected']) });
export interface LineupVersion { id: string; match_id: string; entry_id: string; version: number; status: 'draft' | 'submitted' | 'approved' | 'observed' | 'rejected'; snapshot: { players: z.infer<typeof lineupPlayerSchema>[]; staffIds: string[] }; rule_version: number; good_faith_version: number; reason: string; created_at: string; review_reason: string | null }
