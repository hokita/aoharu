export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface MediaSource {
  matchMedia(query: string): { readonly matches: boolean };
}

export function reducedMotionReader(source: MediaSource): () => boolean {
  return () => source.matchMedia(REDUCED_MOTION_QUERY).matches;
}
