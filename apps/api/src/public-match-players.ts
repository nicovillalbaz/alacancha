import type { MatchEventKind, MatchJournalEvent, PublicMatchPlayer } from '@torneos/shared';
import type { playerStatNames } from './statistics.ts';

type FrozenPlayer = { registrationId: string; shirtNumber?: number | null };
export type PublicMatchRoster = Record<PublicMatchPlayer['side'], FrozenPlayer[]>;
type Card = { code: string; label: string; color: string };

const markLabels: Partial<Record<MatchEventKind, string>> = {
  goal: 'Gol',
  penalty: 'Gol de penal',
  own_goal: 'Autogol',
  shootout_goal: 'Penal convertido en tanda',
  yellow: 'Tarjeta amarilla',
  second_yellow: 'Segunda amarilla',
  red: 'Tarjeta roja',
};

export function publicMatchPlayers(
  roster: PublicMatchRoster,
  activeEvents: MatchJournalEvent[],
  names: Awaited<ReturnType<typeof playerStatNames>>,
  entries: Record<PublicMatchPlayer['side'], string>,
  cards: Card[],
): PublicMatchPlayer[] {
  return (['home', 'away'] as const).flatMap(side => {
    const players = new Map<string, PublicMatchPlayer>();
    function addPlayer(registrationId: string, shirtNumber?: number | null) {
      const published = names.get(registrationId);
      if (!published?.publicName) return;
      const previous = players.get(published.registrationId);
      if (previous) return previous;
      const player: PublicMatchPlayer = {
        side,
        name: published.name,
        shirtNumber: shirtNumber === undefined ? published.shirtNumber : shirtNumber,
        marks: [],
      };
      players.set(published.registrationId, player);
      return player;
    }

    for (const player of roster[side]) addPlayer(player.registrationId, player.shirtNumber);
    for (const event of activeEvents) {
      if (event.teamEntryId !== entries[side]) continue;
      if (event.relatedRegistrationId) addPlayer(event.relatedRegistrationId);
      if (!event.registrationId) continue;
      const player = addPlayer(event.registrationId);
      const card = event.kind === 'custom_card' ? cards.find(item => item.code === event.cardCode) : undefined;
      const label = card?.label ?? markLabels[event.kind];
      if (!player || !label) continue;
      const mark = player.marks.find(item => item.kind === event.kind && item.label === label && item.color === card?.color);
      if (mark) mark.count++;
      else player.marks.push({ kind: event.kind, label, color: card?.color, count: 1 });
    }
    return [...players.values()].sort((left, right) =>
      (left.shirtNumber ?? Infinity) - (right.shirtNumber ?? Infinity) || left.name.localeCompare(right.name, 'es'));
  });
}
