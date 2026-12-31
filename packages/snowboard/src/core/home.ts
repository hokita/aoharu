export const HOME_PATH = '/';

function sameSiteUrl(referrer: string, origin: string): URL | null {
  if (!URL.canParse(referrer)) return null;
  const url = new URL(referrer);
  return url.origin === origin ? url : null;
}

export function homeHref(referrer: string, origin: string): string {
  const from = sameSiteUrl(referrer, origin);
  return from?.pathname === HOME_PATH ? `${from.pathname}${from.search}` : HOME_PATH;
}
