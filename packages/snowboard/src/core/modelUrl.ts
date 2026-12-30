export function modelUrl(base: string, path: string, versions: Record<string, string>): string {
  const version = versions[path];
  if (!version) throw new Error(`no build version for ${path}`);
  return `${base}${path}?v=${version}`;
}
