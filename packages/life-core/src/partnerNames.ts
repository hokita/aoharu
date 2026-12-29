export const PARTNER_NAMES: readonly string[] = [
  'あおい',
  'あきら',
  'あさひ',
  'いずみ',
  'いつき',
  'かおる',
  'けい',
  'しのぶ',
  'そら',
  'たまき',
  'ちあき',
  'ちひろ',
  'つかさ',
  'つばさ',
  'なお',
  'なぎさ',
  'なつき',
  'のぞみ',
  'はる',
  'ひかる',
  'ひなた',
  'ひびき',
  'ひろみ',
  'まこと',
  'まひろ',
  'みずき',
  'みつき',
  'ゆう',
  'ゆうき',
  'りつ',
  'るい',
  'れい',
];

const PARTNER_NAME_SHAPE = /^[ぁ-ゖ]{1,6}$/;

export function isPartnerName(value: unknown): value is string {
  return typeof value === 'string' && PARTNER_NAME_SHAPE.test(value);
}

export function drawPartnerName(draw: number, taken: readonly string[]): string {
  const free = PARTNER_NAMES.filter((name) => !taken.includes(name));
  const pool = free.length > 0 ? free : PARTNER_NAMES;
  return pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))];
}
