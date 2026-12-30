export const LAYERS = ['kit', 'hats', 'bass', 'pad', 'arp', 'lead', 'fx'] as const;
export type Layer = (typeof LAYERS)[number];

export type Variant = 'main' | 'fill' | 'call' | 'answer' | 'echo' | 'riser';
type Section = 'intro' | 'a' | 'b' | 'break';
export type Phrase = { section: Section; layers: Partial<Record<Layer, Variant>> };
export type Stem = { layer: Layer; variant: Variant };

const GROOVE = { hats: 'main', bass: 'main', pad: 'main', arp: 'main' } as const;

export const INTRO: Phrase = {
  section: 'intro',
  layers: { hats: 'main', pad: 'main', arp: 'main', fx: 'riser' },
};

export const LOOP: readonly Phrase[] = [
  { section: 'a', layers: { kit: 'main', ...GROOVE } },
  { section: 'a', layers: { kit: 'fill', ...GROOVE, fx: 'riser' } },
  { section: 'b', layers: { kit: 'main', ...GROOVE, lead: 'call' } },
  { section: 'b', layers: { kit: 'main', ...GROOVE, lead: 'answer', fx: 'riser' } },
  { section: 'break', layers: { pad: 'main', lead: 'echo', fx: 'riser' } },
];

export type Sequence = { loopIndex: number | null };

export function startSequence(): Sequence {
  return { loopIndex: null };
}

export function nextPhrase(
  sequence: Sequence,
  started: boolean,
): { phrase: Phrase; sequence: Sequence } {
  if (sequence.loopIndex === null && !started) return { phrase: INTRO, sequence };
  const index = sequence.loopIndex ?? 0;
  return { phrase: LOOP[index % LOOP.length], sequence: { loopIndex: index + 1 } };
}

export function stemKey(stem: Stem): string {
  return `${stem.layer}:${stem.variant}`;
}

export function stemsOf(phrase: Phrase): Stem[] {
  return LAYERS.flatMap((layer) => {
    const variant = phrase.layers[layer];
    return variant ? [{ layer, variant }] : [];
  });
}

function uniqueStems(phrases: readonly Phrase[]): Stem[] {
  const byKey = new Map(phrases.flatMap(stemsOf).map((stem) => [stemKey(stem), stem]));
  return [...byKey.values()];
}

export const RENDER_ORDER: readonly Stem[] = uniqueStems([INTRO, ...LOOP]);
