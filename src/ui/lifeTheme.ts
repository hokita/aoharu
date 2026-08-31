// Presentation data for 人生ゲーム: how a tier, a stat, or a rank dresses.
//
// Pulled out of LifeScene so the board scene, the lobby and the tests share
// one source of truth. Like playerColors, this is presentation — it may name
// the model's keys (Tier, StatKey) but carries no rules of its own.

import type { Tier } from '../core/life/board';
import type { StatKey } from '../core/life/stats';

/**
 * How each tier reads on the board.
 *
 * The icon is the *only* thing a tile says: which event fires is drawn when
 * the token lands. Colour repeats what the icon already tells you rather than
 * carrying meaning of its own, so the board still reads without it. `fill`
 * tints the chip, `stroke` rims it, `badge` is the disc behind the icon.
 */
export const TIER_THEME: Record<
  Tier,
  { icon: string; fill: number; stroke: number; badge: number }
> = {
  great: { icon: '🌟', fill: 0x0e3b2e, stroke: 0x54d98c, badge: 0x1c5a44 },
  good: { icon: '😊', fill: 0x16331e, stroke: 0x3f7f5c, badge: 0x24503a },
  bad: { icon: '😥', fill: 0x33202c, stroke: 0x7f4550, badge: 0x4a2f3d },
  terrible: { icon: '💀', fill: 0x38151d, stroke: 0xff8a8a, badge: 0x552430 },
};

/**
 * One emoji per stat, for the HUD pills and the popup grid. OS emoji font,
 * so none of these belong in LIFE_GLYPHS' DotGothic16 subset.
 */
export const STAT_ICONS: Record<StatKey, string> = {
  money: '💰',
  smart: '🧠',
  beauty: '✨',
  art: '🎨',
  sport: '⚽',
  stress: '😰',
};

/**
 * One badge per rank on the result panel. Fourth place is deliberately
 * blank: the row number already says 4位, and a booby prize is not the tone.
 */
export const RANK_BADGES = ['🥇', '🥈', '🥉', ''];
