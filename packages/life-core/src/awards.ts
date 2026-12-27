import { childrenOf } from './romance';
import type { Stats } from './stats';

export const AWARD_BONUS = 100;

export interface AwardPlayer {
  stats: Stats;
  children?: unknown;
}

export interface Award {
  id: string;
  icon: string;
  label: string;
  value: (player: AwardPlayer) => number;
  min: number;
}

const statAward = (id: keyof Stats, icon: string, label: string): Award => ({
  id,
  icon,
  label,
  value: (player) => player.stats[id],
  min: 0,
});

export const AWARDS: Award[] = [
  statAward('money', '💰', 'お金持ち'),
  statAward('smart', '🧠', 'ものしり'),
  statAward('beauty', '✨', 'おしゃれ'),
  statAward('art', '🎨', 'げいじゅつか'),
  statAward('sport', '🏃', 'スポーツまん'),
  {
    id: 'calm',
    icon: '😌',
    label: 'のんびり',
    value: (player) => -player.stats.stress,
    min: Number.NEGATIVE_INFINITY,
  },
  {
    id: 'family',
    icon: '👪',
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

export const AWARD_BADGE_CAP = 4;

export const MORE_AWARDS = '…';

export function awardBadge(awards: Award[]): string {
  const icons = AWARDS.filter((award) => awards.includes(award)).map((award) => award.icon);
  const drawn = icons.slice(0, AWARD_BADGE_CAP).join('');
  return icons.length > AWARD_BADGE_CAP ? drawn + MORE_AWARDS : drawn;
}
