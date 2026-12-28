export const ENTRANCE_MS = 220;

interface Fadeable {
  setAlpha(alpha: number): unknown;
}

interface EntranceScene {
  tweens: { add(config: object): unknown };
}

export function fadeIn(
  scene: EntranceScene,
  targets: Fadeable[],
  { delay }: { delay: number },
  reducedMotion: () => boolean,
): void {
  if (reducedMotion()) return;
  for (const target of targets) target.setAlpha(0);
  scene.tweens.add({ targets, alpha: 1, duration: ENTRANCE_MS, delay, ease: 'Sine.easeOut' });
}
