import type { StandingTotals } from '@torneos/shared';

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
  status?: 'official' | 'provisional';
  shootout?: string;
};

export type PublicMatchSection = {
  key: string | number;
  title: string;
  dateLabel?: string;
  matches: PublicMatchListItem[];
  selectDay?: number;
};

export type PublicStandingTotals = Pick<StandingTotals,
  'played' | 'wins' | 'draws' | 'losses' | 'goalsFor' | 'goalsAgainst' | 'goalDifference' | 'points'>;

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
