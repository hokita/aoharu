const FACE = '16px "DotGothic16"';
/** Long enough for a subset on a slow link, short enough not to stall a panel. */
const TIMEOUT_MS = 1500;

/**
 * Waits until DotGothic16 can draw `text`, or until the timeout.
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
