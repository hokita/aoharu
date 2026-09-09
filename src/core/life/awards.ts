// The category awards handed out at the line, and what they are worth.
//
// The ranking alone judges a life by one number, which collapses every
// strategy into "max everything". These are the other ways to win: seven
// categories, each taken by whoever led it, each worth AWARD_BONUS on top of
// the total. A life that went all-in on 芸術 loses the ranking and still
// leaves with something.
//
// Pure arithmetic over a finished table, like `score` — nothing here reads
// the board, the reducer, or the room, and nothing is written back into the
// synced document. Rebalancing the awards is edits to this file and nothing
// else. It imports `childrenOf` from romance.ts and the stat types from
// stats.ts, and neither imports back, so the module tree stays a tree.

import { childrenOf } from './romance';
import type { Stats } from './stats';

/** What one award is worth at the final ranking, like `CHILD_BONUS` a head. */
export const AWARD_BONUS = 100;

/** As much of a player as an award reads: the six stats and the family. */
export interface AwardPlayer {
  stats: Stats;
  /** Absent on a document written before children existed; read via childrenOf. */
  children?: unknown;
}

export interface Award {
  id: string;
  /**
   * Drawn beside the winner's name on the result panel. OS emoji, so — like
   * `familyBadge`'s 💍/👶 — deliberately absent from LIFE_GLYPHS: Zen Maru
   * Gothic has nothing to say about them and there is no subset to preload.
   *
   * One code point each, which `awardBadge`'s cap counts in and the tests
   * hold as an invariant: a ZWJ sequence like 👨‍👩‍👧 is five, and splits into
   * three separate glyphs wherever the sequence itself is unsupported —
   * three badges' worth of row for one award.
   */
  icon: string;
  /** The category, for a ceremony that reads them out. */
  label: string;
  /**
   * The number this award ranks on; the largest takes it. Stress is the one
   * where down is up, so its own entry negates.
   */
  value: (player: AwardPlayer) => number;
  /**
   * What the leader must beat to earn it at all. A table where nobody
   * painted a thing has no 芸術家 in it — handing that to whoever sits at
   * seat 0 with a flat zero would be a lie worth AWARD_BONUS.
   *
   * のんびり is the exception, and why this is a number rather than a flag:
   * somebody always carries the least stress, zero included, so its floor is
   * -Infinity and the award always finds a winner.
   */
  min: number;
}

/** One stat award: the largest holding takes it, and zero takes nothing. */
const statAward = (id: keyof Stats, icon: string, label: string): Award => ({
  id,
  icon,
  label,
  value: (player) => player.stats[id],
  min: 0,
});

/**
 * The seven categories, in the order the badges are drawn.
 *
 * Money first because it is the stat every life starts with, then the four a
 * life builds, then the two that measure how it was lived.
 */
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
    // Negated so the largest `value` still wins: stress is the one stat
    // where down is up, the same asymmetry `score` subtracts for.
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

/**
 * Which awards each player took, index-parallel to `players`.
 *
 * A category goes to the single player holding the largest `value`, provided
 * it beats the award's own `min`; ties break by ascending player index — the
 * rule `rankPlayers` already breaks equal totals by, so every client agrees
 * on who took what without a draw to synchronise. The categories are
 * independent, so one run that swept the board takes all seven.
 */
export function awardsOf(players: AwardPlayer[]): Award[][] {
  const taken: Award[][] = players.map(() => []);
  for (const award of AWARDS) {
    let winner = -1;
    let best = award.min;
    players.forEach((player, index) => {
      // Strictly greater on both counts: it keeps the first of a tie, and
      // holds back an award whose leader only matched its floor.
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

/**
 * The most icons one name carries, for the reason `BADGE_CHILD_CAP` exists:
 * the ranking row is a single line on a 420px canvas, already holding a rank,
 * a name of up to ten characters, and up to nine 💍👶 of family badge. A solo
 * run takes very nearly every category — money and stress alone are all but
 * guaranteed — so an uncapped badge is what walks that line off the panel.
 */
export const AWARD_BADGE_CAP = 4;

/**
 * Drawn in place of the icons the cap dropped, so a shortened badge says so
 * rather than quietly under-reporting a life. A text glyph, not emoji: it is
 * already in board.ts's UI_TEXT (the popup's stress note ends in one), so the
 * Zen Maru Gothic subset preloads it with everything else.
 */
export const MORE_AWARDS = '…';

/**
 * The icons after a name, in AWARDS order — never more than
 * `AWARD_BADGE_CAP` of them, plus `MORE_AWARDS` when that dropped any.
 * Parallel to `familyBadge`, cap and all.
 *
 * Only the drawing is capped. `rankPlayers` counts every award into the
 * total, so a life that swept the board is paid for all of it.
 */
export function awardBadge(awards: Award[]): string {
  const icons = AWARDS.filter((award) => awards.includes(award)).map((award) => award.icon);
  const drawn = icons.slice(0, AWARD_BADGE_CAP).join('');
  return icons.length > AWARD_BADGE_CAP ? drawn + MORE_AWARDS : drawn;
}
