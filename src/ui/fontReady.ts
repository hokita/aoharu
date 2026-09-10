import type Phaser from 'phaser';

export const FACE = '16px "Zen Maru Gothic"';
/**
 * The same face at weight 700. Exported alongside `FACE` so main.ts's
 * pre-boot gate can await both from one place — LifeScene's 青春 wordmark
 * (`fontStyle: 'bold'`) is the only label anywhere that draws this weight,
 * and a canvas rasterisation of it done before this subset lands keeps the
 * fallback face for the whole session exactly like a missed regular-weight
 * subset would.
 */
export const BOLD_FACE = `bold ${FACE}`;
/** Long enough for a subset on a slow link, short enough not to stall a panel. */
const TIMEOUT_MS = 1500;

/**
 * Waits until Zen Maru Gothic — both weights this game ever requests — can
 * draw `text`, or until the timeout.
 *
 * Phaser paints text onto canvas and never reflows it, and Google Fonts
 * splits Japanese into unicode-range subsets that only download when
 * something needs them. Static UI labels are covered by the sample string
 * in main.ts, but player names arrive at runtime — without this they draw
 * in the fallback font and stay there. Never rejects: a blocked fonts CDN
 * must degrade to the fallback glyphs, not stop the board from rendering.
 * Both weights race the same single timeout rather than one each — one slow
 * subset must not double the worst-case wait.
 */
export function ensureGlyphs(text: string): Promise<void> {
  if (text === '') return Promise.resolve();
  return Promise.race([
    Promise.all([document.fonts.load(FACE, text), document.fonts.load(BOLD_FACE, text)]).then(
      () => undefined,
    ),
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
