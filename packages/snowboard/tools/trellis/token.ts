const TOKEN_SETUP_NEEDED = 'HF_TOKEN setup needed';

export type SpaceErrorKind = 'quota' | 'payment' | 'other';

export function requireToken(env: Record<string, string | undefined>): string {
  const token = env.HF_TOKEN?.trim();
  if (!token) throw new Error(TOKEN_SETUP_NEEDED);
  return token;
}

export function redactToken(text: string, token: string): string {
  return text.split(token).join('[HF_TOKEN]');
}

const QUOTA = /quota|runs limit|exceeded your/i;
const PAYMENT = /\bpro\b|payment|credit|billing|subscri|upgrade/i;

export function classifySpaceError(message: string): SpaceErrorKind {
  if (QUOTA.test(message)) return 'quota';
  if (PAYMENT.test(message)) return 'payment';
  return 'other';
}
