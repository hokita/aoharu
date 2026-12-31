import type { BuildStamp } from '../src/core/build.ts';

const SHORT_SHA = 7;
const COMMIT_SHA = /^[0-9a-f]{40}$/;

type Env = { GITHUB_SHA?: string | undefined };

export function commitSha(env: Env, gitHead: () => string): string {
  const sha = (env.GITHUB_SHA ?? gitHead()).trim();
  if (!COMMIT_SHA.test(sha)) throw new Error(`not a commit hash: "${sha}"`);
  return sha;
}

export function buildStamp(sha: string, builtAt: Date): BuildStamp {
  return { sha: sha.slice(0, SHORT_SHA), date: builtAt.toISOString().slice(0, 10) };
}
