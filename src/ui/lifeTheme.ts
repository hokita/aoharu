// Presentation data for 人生ゲーム: how a tier, a stat, or a rank dresses.
//
// Pulled out of LifeScene so the board scene, the lobby and the tests share
// one source of truth. Like playerColors, this is presentation — it may name
// the model's keys (Tier, StatKey) but carries no rules of its own.
//
// Icons are SVG files under public/life-icons, drawn as white glyphs so one
// texture serves every colour via tint. Sources: game-icons.net (CC BY 3.0 —
// Lorc, Delapouite, sbed) and Kenney's board-game icons (CC0).

import type { Tier } from '../core/life/board';
import type { StatKey } from '../core/life/stats';

/**
 * How each tier reads on the board.
 *
 * The icon is the *only* thing a tile says: which event fires is drawn when
 * the token lands. Colour repeats what the icon already tells you rather than
 * carrying meaning of its own, so the board still reads without it. `fill`
 * tints the chip, `stroke` rims it, `badge` is the disc behind the icon,
 * `iconTint` colours the white glyph itself.
 */
export const TIER_THEME: Record<
  Tier,
  { icon: string; iconTint: number; fill: number; stroke: number; badge: number }
> = {
  great: {
    icon: 'life-icon-great',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0xf6c344,
  },
  good: {
    icon: 'life-icon-good',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0x79cf9b,
  },
  bad: {
    icon: 'life-icon-bad',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0x9fb3cc,
  },
  terrible: {
    icon: 'life-icon-terrible',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0xe8695f,
  },
};

/**
 * How a ハートマス reads on the board.
 *
 * Shaped like a tier's entry so `paintStage` can dress it the same way, but
 * deliberately outside TIER_THEME: the square belongs to no tier, and the
 * pink is the point. The day palette has eight hues on its cream ground: the
 * four tiers take gold, green, blue and red, カードマス takes purple and
 * 給料マス teal — pink is the one left, so the gamble can't be misread as any
 * one outcome.
 */
export const HEART_THEME = {
  icon: 'life-icon-heart',
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0xff9ab8,
};

/**
 * How a カードマス reads on the board.
 *
 * Shaped like a tier's entry so `paintStage` can dress it the same way. It
 * wore a text label until the board became a path of icons; now it carries a
 * glyph like every other square, and purple is the hue left once the four
 * tiers (gold, green, blue, red), the pink ハートマス and the teal 給料マス
 * have taken theirs of the day palette's eight.
 */
export const CARD_THEME = {
  icon: 'life-icon-card',
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0xb39bea,
};

/** One icon texture per stat, for the HUD pills. */
export const STAT_ICONS: Record<StatKey, string> = {
  money: 'life-icon-money',
  smart: 'life-icon-smart',
  beauty: 'life-icon-beauty',
  art: 'life-icon-art',
  sport: 'life-icon-sport',
  stress: 'life-icon-stress',
};

/**
 * How a 給料マス reads on the board.
 *
 * Shaped like HEART_THEME, and outside TIER_THEME for the same reason: the
 * square belongs to no tier. Teal, because the rest of the day palette's
 * eight hues are spoken for — gold, green, blue and red are the tiers,
 * purple is カードマス and pink is ハートマス — and because it is the one
 * square that pays in お金, whose icon it borrows. Declared below STAT_ICONS
 * on purpose: it reads that map at module load, so the order is
 * load-bearing.
 */
export const PAYDAY_THEME = {
  icon: STAT_ICONS.money,
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0x6fc9c0,
};

/** The one medal texture the result panel tints per rank. */
export const MEDAL_ICON = 'life-icon-medal';

/**
 * One tint per rank on the result panel: gold, silver, bronze. Fourth place
 * is deliberately null — the row number already says 4位, and a booby prize
 * is not the tone.
 */
export const RANK_MEDAL_TINTS: readonly [number, number, number, null] = [
  0xe0a92b,
  0x9aa6bd,
  0xc07a45,
  null,
];

/**
 * The die face for a roll of 1..6, replacing any printed digit.
 *
 * Anything else draws the blank face rather than a key nobody registered.
 * The die has six pictures; the *roll* has no such ceiling — スピードくつ
 * adds 3 and stacks to the hand cap, so 15 is reachable — and the token is
 * meant to move that far, so the number is bounded only here, where it is
 * drawn. Phaser answers an unregistered key with its missing-texture
 * checkerboard instead of throwing, which would put a broken image on
 * every client at the exact moment the card paid off. Total for the same
 * reason `revealStep` is: the roll comes off a turn log, which is network
 * data.
 */
export function dieIcon(roll: number): string {
  const face = Number.isInteger(roll) && roll >= 1 && roll <= 6;
  return face ? `life-icon-die-cube-${roll}` : 'life-icon-die-cube-blank';
}

/**
 * Every icon texture and the file that backs it, for the scene's preload
 * loop. Paths are relative to Vite's public directory, like menu-bg.webp.
 */
export const LIFE_ICON_FILES: Record<string, string> = {
  'life-icon-great': 'life-icons/round-star.svg',
  'life-icon-good': 'life-icons/thumb-up.svg',
  'life-icon-bad': 'life-icons/thumb-down.svg',
  'life-icon-terrible': 'life-icons/death-skull.svg',
  'life-icon-money': 'life-icons/two-coins.svg',
  'life-icon-smart': 'life-icons/graduate-cap.svg',
  'life-icon-beauty': 'life-icons/sparkles.svg',
  'life-icon-art': 'life-icons/palette.svg',
  'life-icon-sport': 'life-icons/soccer-ball.svg',
  'life-icon-stress': 'life-icons/lightning-storm.svg',
  'life-icon-heart': 'life-icons/heart.svg',
  'life-icon-card': 'life-icons/card-pickup.svg',
  'life-icon-medal': 'life-icons/award.svg',
  // The thrown die is the one icon that is not a white glyph: the cube's
  // three faces need three tones, so these carry their own colours and the
  // scene draws them untinted. The flat die-*.svg files stay for MenuScene,
  // which tints one with each card's accent — a job a multi-tone cube
  // cannot do.
  'life-icon-die-cube-blank': 'life-icons/die-cube-blank.svg',
  'life-icon-die-cube-1': 'life-icons/die-cube-1.svg',
  'life-icon-die-cube-2': 'life-icons/die-cube-2.svg',
  'life-icon-die-cube-3': 'life-icons/die-cube-3.svg',
  'life-icon-die-cube-4': 'life-icons/die-cube-4.svg',
  'life-icon-die-cube-5': 'life-icons/die-cube-5.svg',
  'life-icon-die-cube-6': 'life-icons/die-cube-6.svg',
};
