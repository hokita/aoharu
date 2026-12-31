const DEGREES = Math.PI / 180;

export type LandingQuality = 'clean' | 'sketchy' | 'fall';

export const LANDING = {
  spinClean: 50 * DEGREES,
  spinSketchy: 90 * DEGREES,
  spinFastSketchy: 80 * DEGREES,
  fastSpeed: 8,
  flipClean: 50 * DEGREES,
  flipSketchy: 100 * DEGREES,
  impactClean: 11,
  impactSketchy: 15,
  sketchyPay: 0.5,
};

const RANK: LandingQuality[] = ['clean', 'sketchy', 'fall'];

function graded(value: number, clean: number, sketchy: number): LandingQuality {
  if (value <= clean) return 'clean';
  return value <= sketchy ? 'sketchy' : 'fall';
}

export function spinQuality(off: number, speed: number): LandingQuality {
  const sketchy = speed >= LANDING.fastSpeed ? LANDING.spinFastSketchy : LANDING.spinSketchy;
  return graded(off, LANDING.spinClean, sketchy);
}

export function flipQuality(off: number): LandingQuality {
  return graded(off, LANDING.flipClean, LANDING.flipSketchy);
}

export function impactQuality(impact: number): LandingQuality {
  return graded(impact, LANDING.impactClean, LANDING.impactSketchy);
}

export function worstOf(qualities: LandingQuality[]): LandingQuality {
  return RANK[Math.max(...qualities.map((quality) => RANK.indexOf(quality)))] ?? 'clean';
}
