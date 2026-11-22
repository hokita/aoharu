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
const TAG = /^nodejs(\d+)_\d{8}_(\d+)_(\d+)_(\d+)_RC\d+$/;

function parseVersion(text: string): Version | null {
  const match = VERSION.exec(text.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function compare(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function tagName(entry: string): string {
  return entry.trim().split(/[:/]/).pop() ?? '';
}

type ParsedTag = { tag: string; version: Version };

function isParsed(entry: ParsedTag | null): entry is ParsedTag {
  return entry !== null;
}

function parseTag(entry: string): ParsedTag | null {
  const tag = tagName(entry);
  const match = TAG.exec(tag);
  if (!match || match[1] !== match[2]) return null;
  return { tag, version: [Number(match[2]), Number(match[3]), Number(match[4])] };
}

const GOOGLE_RUNTIMES =
  'asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes';

export function googleRuntimeRepository(production: string): string {
  const version = parseVersion(production);
  if (!version) throw new Error(`unparseable production version: ${production.trim()}`);
  return `${GOOGLE_RUNTIMES}/nodejs${version[0]}`;
}

export function judgeRuntime(input: RuntimeInput): RuntimeVerdict {
  const production = input.production.trim();
  if (production === '') throw new Error('production Node version is empty');
  const current = parseVersion(production);
  if (!current) throw new Error(`unparseable production version: ${production}`);
  const major = current[0];

  const majorTags = input.googleTags
    .map(parseTag)
    .filter(isParsed)
    .filter((entry) => entry.version[0] === major);
  if (majorTags.length === 0) {
    throw new Error(
      `cannot read Google's nodejs${major} tags: no tag matches nodejs${major}_<date>_<maj>_<min>_<patch>_RC<nn>`,
    );
  }
  const listed = input.releases.some((release) => {
    const version = parseVersion(release.version);
    return version !== null && compare(version, current) === 0;
  });
  if (!listed) throw new Error(`index.json has no entry for ${production}`);

  const newer: { text: string; version: Version }[] = [];
  for (const release of input.releases) {
    if (!release.security) continue;
    const version = parseVersion(release.version);
    if (!version || version[0] !== major || compare(version, current) <= 0) continue;
    newer.push({ text: `v${version.join('.')}`, version });
  }
  newer.sort((a, b) => compare(a.version, b.version));
  if (newer.length === 0) {
    return {
      status: 'ok',
      message: `Production runs ${production}; no newer security release in Node ${major}.`,
    };
  }

  const newestTag = majorTags.sort((a, b) => compare(b.version, a.version))[0];
  const covered = newer.filter((release) => compare(release.version, newestTag.version) <= 0);
  const highestCovered = covered[covered.length - 1];
  if (highestCovered) {
    return {
      status: 'fail',
      message: `Google has published nodejs${major} ${newestTag.tag} with Node ≥${highestCovered.text}; production runs ${production}. Force a functions rebuild (\`npx firebase-tools@15.28.2 deploy --only functions:submitScore\`; a plain deploy skips the unchanged function) or confirm the automatic base-image update.`,
    };
  }
  return {
    status: 'warn',
    message: `Google hasn't published a nodejs${major} image with Node ${newer[0].text} yet; production runs ${production}.`,
  };
}
