const KMH_PER_MS = 3.6;
const GROUPED = new Intl.NumberFormat('en-US');

export function speedText(speed: number): string {
  return String(Math.round(speed * KMH_PER_MS));
}

export function scoreText(score: number): string {
  return GROUPED.format(score);
}
