import type { PublicMatchStatus, StandingTotals } from '@torneos/shared';

export type PublicDisplayTeam = {
  name: string;
  teamId?: string | null;
  entryId?: string | null;
  color?: string | null;
  hasShield?: boolean;
};

export type PublicMatchListItem = {
  detail: { kind: 'partido' | 'cruce'; id: string };
  home: PublicDisplayTeam;
  away: PublicDisplayTeam;
  date?: string | null;
  time?: string | null;
  label?: string | null;
  score?: string | null;
  status?: PublicMatchStatus;
  shootout?: string;
};

export type PublicMatchSection = {
  key: string | number;
  title: string;
  dateLabel?: string;
  dates?: Array<string | null>;
  matches: PublicMatchListItem[];
  selectDay?: number;
};

export function matchSectionForDate(sections: PublicMatchSection[], today: string) {
  let next: { date: string; key: PublicMatchSection['key'] } | undefined;
  let last: typeof next;
  for (const section of sections) {
    if (!section.matches.length) continue;
    for (const value of [...(section.dates ?? []), ...section.matches.map(match => match.date)]) {
      if (!value) continue;
      const date = value.slice(0, 10);
      if (date === today) return section.key;
      if (date > today && (!next || date < next.date)) next = { date, key: section.key };
      if (date < today && (!last || date > last.date)) last = { date, key: section.key };
    }
  }
  return next?.key ?? last?.key;
}

export type PublicStandingTotals = Pick<StandingTotals,
  'played' | 'wins' | 'draws' | 'losses' | 'goalsFor' | 'goalsAgainst' | 'goalDifference' | 'points'>;

export type PublicTeamTotals = Omit<PublicStandingTotals, 'points'> & { points?: number };

export type PublicScorer = { name:string; entryId?:string; goals:number; teamGoals?:Array<{entryId:string;goals:number}> };

export function publicTeamScorers(scorers:PublicScorer[], entryId:string|undefined) {
  if (!entryId) return [];
  return scorers.map(scorer=>({name:scorer.name,
    goals:scorer.teamGoals?scorer.teamGoals.find(team=>team.entryId===entryId)?.goals??0:scorer.entryId===entryId?scorer.goals:0,
  })).filter(scorer=>scorer.goals>0).sort((a,b)=>b.goals-a.goals||a.name.localeCompare(b.name)).slice(0,3);
}

export function publicTeamRecord(teamId:string, matches:Iterable<{
  homeId:string|null; awayId:string|null; homeGoals:number; awayGoals:number;
}>):PublicTeamTotals {
  const totals:PublicTeamTotals={played:0,wins:0,draws:0,losses:0,goalsFor:0,goalsAgainst:0,goalDifference:0};
  for(const match of matches){
    const home=match.homeId===teamId;
    if(!home&&match.awayId!==teamId)continue;
    const goalsFor=home?match.homeGoals:match.awayGoals;
    const goalsAgainst=home?match.awayGoals:match.homeGoals;
    totals.played++;
    totals.goalsFor+=goalsFor;
    totals.goalsAgainst+=goalsAgainst;
    if(goalsFor>goalsAgainst)totals.wins++;
    else if(goalsFor===goalsAgainst)totals.draws++;
    else totals.losses++;
  }
  totals.goalDifference=totals.goalsFor-totals.goalsAgainst;
  return totals;
}

export type PublicStandingRow = {
  key: string | number;
  team: PublicDisplayTeam;
  position: number | null;
  emptyPosition?: string;
  shared?: boolean;
  qualified?: boolean;
  totals?: PublicStandingTotals;
};

export type PublicTeamListItem = {
  key: string;
  team: PublicDisplayTeam;
  label?: string;
  summary?: string;
  total?: number | string;
  rank?: number;
};

export function placesQualify(first:number,count:number,qualifies:(position:number)=>boolean) {
  for (let position=first;position<first+count;position++) {
    if (!qualifies(position)) return false;
  }
  return true;
}
