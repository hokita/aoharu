const KEY_SETUP_NEEDED = 'MESHY_API_KEY setup needed';

export function requireKey(env: Record<string, string | undefined>): string {
  const key = env.MESHY_API_KEY?.trim();
  if (!key) throw new Error(KEY_SETUP_NEEDED);
  return key;
}

export function redactKey(text: string, key: string): string {
  return text.split(key).join('[MESHY_API_KEY]');
}
