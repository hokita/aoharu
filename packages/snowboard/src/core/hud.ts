const KMH_PER_MS = 3.6;

export function hudText(seconds: number, speed: number): string {
  const tenths = Math.floor(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${minutes}:${rest} · ${Math.round(speed * KMH_PER_MS)} km/h`;
}
