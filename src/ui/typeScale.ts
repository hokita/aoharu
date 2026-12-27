export const TYPE = {
  caption: 13,
  body: 16,
  label: 20,
  title: 28,
  display: 36,
  hero: 48,
} as const;

export function px(size: number): string {
  return `${size}px`;
}
