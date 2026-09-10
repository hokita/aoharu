import type Phaser from 'phaser';

export const FACE = '16px "Zen Maru Gothic"';
/**
 * The same face at weight 700. `ensureGlyphs` below does not await this —
 * it gates *runtime-typed* text (player names, leaderboard entries), and
 * every one of those call sites (`LifeLobbyScene`, `LifeScene`, `MenuScene`,
 * `BirdScene`) draws at the default weight; the only `fontStyle: 'bold'`
 * anywhere in this codebase is `LifeScene`'s 青春 wordmark, which is a fixed
 * label painted once at scene creation, not a name `ensureGlyphs` ever
 * touches. Awaiting it here too would make every production visitor to the
 * *released* bird game — whose leaderboard also goes through
 * `ensureGlyphs` — download a 700-weight subset for a game (人生ゲーム)
 * they cannot even reach. `main.ts`'s pre-boot gate awaits this instead,
 * behind `isDebug`, before the wordmark can ever paint.
 */
export const BOLD_FACE = `bold ${FACE}`;
/** Long enough for a subset on a slow link, short enough not to stall a panel. */
const TIMEOUT_MS = 1500;

/**
 * Waits until Zen Maru Gothic can draw `text`, or until the timeout.
 *
 * Phaser paints text onto canvas and never reflows it, and Google Fonts
 * splits Japanese into unicode-range subsets that only download when
 * something needs them. Static UI labels are covered by the sample string
 * in main.ts, but player names arrive at runtime — without this they draw
 * in the fallback font and stay there. Never rejects: a blocked fonts CDN
 * must degrade to the fallback glyphs, not stop the board from rendering.
 */
export function ensureGlyphs(text: string): Promise<void> {
  if (text === '') return Promise.resolve();
  return Promise.race([
    document.fonts.load(FACE, text).then(() => undefined),
    new Promise<void>((resolve) => {
      setTimeout(resolve, TIMEOUT_MS);
    }),
  ]).catch(() => undefined);
}

/**
 * Sets `value` on `target`, forcing a repaint even when the string has not
 * changed.
 *
 * Phaser's `setText` returns early on an unchanged string, so re-rendering a
 * name after `ensureGlyphs` resolves would paint nothing — and the name would
 * keep the fallback font for the whole session, which is the exact failure
 * `ensureGlyphs` exists to fix. Every text that draws a *typed* name goes
 * through here; fixed labels are covered by main.ts's preload and do not need
 * it.
 */
export function repaintText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text === value) target.setText('');
  target.setText(value);
}
