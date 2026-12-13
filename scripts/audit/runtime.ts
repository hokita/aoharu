export type Release = { version: string; security: boolean };

export type RuntimeInput = {
  production: string;
  releases: Release[];
  googleTags: string[];
};

export type RuntimeVerdict = {
  status: 'ok' | 'warn' | 'fail';
  message: string;
};

type Version = [number, number, number];

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/;
const TAG = /^nodejs(\d+)_\d{8}[a-z]?_(\d+)_(\d+)_(\d+)_RC\d+$/;
const LISTING_LINE = /^(\S+)\s+(sha256:[0-9a-f]{64})$/;
const CURRENT_ALIAS = 'public-image-current';
const NEXT_ALIAS = 'public-image-next';
const REBUILD = '`gh workflow run deploy.yml -f rebuild_submit_score=true`';

function parseVersion(text: string): Version | null {
  const match = VERSION.exec(text.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function compare(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function formatVersion(version: Version): string {
  return `v${version.join('.')}`;
}

function tagName(entry: string): string {
  return entry.split(/[:/]/).pop() ?? '';
}

type ListedTag = { tag: string; digest: string };
type ImageTag = { tag: string; version: Version };

function parseListing(lines: string[]): ListedTag[] {
  return lines.map((line) => {
    const match = LISTING_LINE.exec(line.trim());
    if (!match) throw new Error(`tag listing line has no sha256 digest: ${line.trim()}`);
    return { tag: tagName(match[1]), digest: match[2] };
  });
}

function parseImageTag(tag: string, major: number): ImageTag | null {
  const match = TAG.exec(tag);
  if (!match || match[1] !== match[2] || Number(match[2]) !== major) return null;
  return { tag, version: [Number(match[2]), Number(match[3]), Number(match[4])] };
}

function resolveAlias(alias: string, listed: ListedTag[], major: number): ImageTag | null {
  const aliasEntry = listed.find((entry) => entry.tag === alias);
  if (!aliasEntry) return null;
  const candidates = listed
    .filter((entry) => entry.digest === aliasEntry.digest)
    .map((entry) => parseImageTag(entry.tag, major))
    .filter((entry): entry is ImageTag => entry !== null)
    .sort((a, b) => compare(b.version, a.version));
  const resolved = candidates[0];
  if (!resolved) {
    throw new Error(
      `${alias} (${aliasEntry.digest}) matches no nodejs${major}_<date>_<maj>_<min>_<patch>_RC<nn> tag`,
    );
  }
  return resolved;
}

const GOOGLE_RUN_IMAGES =
  'asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/scratch';

export function googleRuntimeRepository(production: string): string {
  const version = parseVersion(production);
  if (!version) throw new Error(`unparseable production version: ${production.trim()}`);
  return `${GOOGLE_RUN_IMAGES}/nodejs${version[0]}`;
}

type NewerRelease = { text: string; version: Version };

function highestCovered(newer: NewerRelease[], image: ImageTag): NewerRelease | undefined {
  return newer.filter((release) => compare(release.version, image.version) <= 0).pop();
}

function describeNext(newer: NewerRelease[], next: ImageTag | null): string {
  if (!next) return `${NEXT_ALIAS} is not published.`;
  const covered = highestCovered(newer, next);
  const image = `${NEXT_ALIAS} is ${next.tag} (Node ${formatVersion(next.version)}`;
  return covered
    ? `${image}, includes ≥${covered.text}).`
    : `${image}), which doesn't include it either.`;
}

export function judgeRuntime(input: RuntimeInput): RuntimeVerdict {
  const production = input.production.trim();
  if (production === '') throw new Error('production Node version is empty');
  const running = parseVersion(production);
  if (!running) throw new Error(`unparseable production version: ${production}`);
  const major = running[0];

  const listed = parseListing(input.googleTags);
  const current = resolveAlias(CURRENT_ALIAS, listed, major);
  if (!current) {
    throw new Error(`cannot read Google's nodejs${major} run image: no ${CURRENT_ALIAS} tag`);
  }
  const next = resolveAlias(NEXT_ALIAS, listed, major);

  const inIndex = input.releases.some((release) => {
    const version = parseVersion(release.version);
    return version !== null && compare(version, running) === 0;
  });
  if (!inIndex) throw new Error(`index.json has no entry for ${production}`);

  const newer: NewerRelease[] = [];
  for (const release of input.releases) {
    if (!release.security) continue;
    const version = parseVersion(release.version);
    if (!version || version[0] !== major || compare(version, running) <= 0) continue;
    newer.push({ text: formatVersion(version), version });
  }
  newer.sort((a, b) => compare(a.version, b.version));
  if (newer.length === 0) {
    return {
      status: 'ok',
      message: `Production runs ${production}; no newer security release in Node ${major}.`,
    };
  }

  const currentImage = `${CURRENT_ALIAS} is nodejs${major} ${current.tag} (Node ${formatVersion(current.version)})`;
  const covered = highestCovered(newer, current);
  if (covered) {
    return {
      status: 'fail',
      message: `${currentImage}, which includes security release ≥${covered.text}; production runs ${production}. Rebuild submitScore: ${REBUILD}.`,
    };
  }
  return {
    status: 'warn',
    message: `Node ${newer[0].text} is a security release, but ${currentImage}, so a rebuild would not pick it up; ${describeNext(newer, next)} Production runs ${production}.`,
  };
}
