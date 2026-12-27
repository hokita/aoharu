import { childrenOf } from './romance';
import type { Stats } from './stats';

export const AWARD_BONUS = 100;

export interface AwardPlayer {
  stats: Stats;
  children?: unknown;
}

export type AwardId = 'money' | 'smart' | 'beauty' | 'art' | 'sport' | 'calm' | 'family';

export interface Award {
  id: AwardId;
  label: string;
  value: (player: AwardPlayer) => number;
  min: number;
}

type StatAwardId = Extract<AwardId, keyof Stats>;

const statAward = (id: StatAwardId, label: string): Award => ({
  id,
  label,
  value: (player) => player.stats[id],
  min: 0,
});

export const AWARDS: Award[] = [
  statAward('money', 'お金持ち'),
  statAward('smart', 'ものしり'),
  statAward('beauty', 'おしゃれ'),
  statAward('art', 'げいじゅつか'),
  statAward('sport', 'スポーツまん'),
  {
    id: 'calm',
    label: 'のんびり',
    value: (player) => -player.stats.stress,
    min: Number.NEGATIVE_INFINITY,
  },
  {
    id: 'family',
    label: 'にぎやかな家族',
    value: (player) => childrenOf(player),
    min: 0,
  },
];

export function awardsOf(players: AwardPlayer[]): Award[][] {
  const taken: Award[][] = players.map(() => []);
  for (const award of AWARDS) {
    let winner = -1;
    let best = award.min;
    players.forEach((player, index) => {
      const value = award.value(player);
      if (value > best) {
        best = value;
        winner = index;
      }
    });
    if (winner >= 0) taken[winner].push(award);
  }
  return taken;
}
