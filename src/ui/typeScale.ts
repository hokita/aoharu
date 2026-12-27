export const TYPE = {
  caption: 13,
  body: 16,
  label: 20,
  title: 28,
  display: 36,
  hero: 48,
} as const;

export type TypeStep = (typeof TYPE)[keyof typeof TYPE];

export function px(size: TypeStep): string {
  return `${size}px`;
}
