# Runtime Check Against public-image-current Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The nightly "Deployed Node runtime" job fails only when a rebuild of submitScore would actually pick up a newer Node security release, i.e. when Google's `public-image-current` run image contains one that production lacks.

**Architecture:** The workflow lists the tags of Google's `scratch/nodejs<major>` run-image package together with their digests (`tag<TAB>digest`, one per line). `judgeRuntime` resolves the `public-image-current` and `public-image-next` aliases to the versioned `nodejs<major>_<date>[a-z]_<maj>_<min>_<patch>_RC<nn>` tag with the same digest, and judges against the current image instead of the newest published tag.

**Tech Stack:** TypeScript run directly by Node 26 (`node scripts/audit/*.ts`), vitest, biome, GitHub Actions, gcloud.

**Spec:** this document's "Design" section (short design, small change; no separate spec file).

## Design

**Why:** On 2026-12-13 the job said "fail: force a rebuild" because the newest tag in `runtimes/nodejs24` was `nodejs24_20261208_24_23_0_RC00`. That image is only `public-image-next`. Cloud Functions builds use `scratch/nodejs24:public-image-current` (`nodejs24_20261202a_24_22_1_RC00`, `sha256:480f6cac…`). A forced rebuild (deploy run 49089808937, build 531f672c…) still produced Node 24.22.1, so the fail was a false alarm.

**Verdicts (the user decided these):**
- ok: production is not behind on any Node `<major>` security release.
- warn (exit 0, no email): a newer security release exists, but `public-image-current` doesn't contain it. Name the current image and its Node version, and say whether `public-image-next` contains it.
- fail (exit 1): `public-image-current` contains a newer security release than production. Tell the reader to run `gh workflow run deploy.yml -f rebuild_submit_score=true`.

This keeps the earlier decision: no fixed image means a pass with a warning; a fixed image that production lacks means a failure. "Fixed image exists" now means "is `public-image-current`", not "is listed".

**Approaches:**
1. **(Picked) One tag listing with digests, resolved in TypeScript.** Change the workflow's `gcloud artifacts docker tags list` to `--format='value(tag,version)'` against `scratch/nodejs<major>`. The alias→version join and all parsing live in `runtime.ts`, so unit tests cover them. It costs one gcloud call, the same as today.
2. **Two `gcloud artifacts docker images describe …:public-image-current/next` calls in the workflow, passing digests as extra CLI args.** This still needs the tag listing to turn a digest into a version, and it splits the logic between bash and TypeScript, where the bash part has no tests. Rejected.

**Package choice (my call):** use `serverless-runtimes/google-24-full/scratch/nodejs<major>`, which is the run image the user verified. `runtimes/nodejs<major>` carries the same aliases and versioned tag names, but with different digests (build image). Today both resolve current→`nodejs24_20261202a_24_22_1_RC00` and next→`nodejs24_20261208_24_23_0_RC00`.

**Bug found on the way:** today's current tag has a letter after the date (`20261202a`). The existing `TAG` regex `^nodejs(\d+)_\d{8}_…` rejects it. The regex must accept `\d{8}[a-z]?`.

**Verified read-only commands (2026-12-13, local gcloud):**
```
R=asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full
gcloud artifacts docker tags list $R/scratch/nodejs24 --format='value(tag,version)'
```
Output: one line per tag, `tag<TAB>sha256:<64 hex>`, 152 lines. Some excerpts:
```
latest	sha256:480f6cacc9a28dbfb1e54d6580108c26ff165897014d506ed00381d2aff5a350
nodejs24_20261202a_24_22_1_RC00	sha256:480f6cacc9a28dbfb1e54d6580108c26ff165897014d506ed00381d2aff5a350
nodejs24_20261208_24_23_0_RC00	sha256:c18e33b36c188429be96d10c91e8c4cbd46192a1f0bcbf43e8b97c499a1f2b91
public-image-current	sha256:480f6cacc9a28dbfb1e54d6580108c26ff165897014d506ed00381d2aff5a350
public-image-next	sha256:c18e33b36c188429be96d10c91e8c4cbd46192a1f0bcbf43e8b97c499a1f2b91
deprecated-public-image-nodejs24_20250605_24_1_0_RC00	sha256:5617fa02…
```
(gcloud also prints `Listing items under project …` on stderr, not stdout.) This cross-check returns the same digests:
```
gcloud artifacts docker images describe $R/scratch/nodejs24:public-image-current --format='value(image_summary.digest)'
gcloud artifacts docker images describe $R/scratch/nodejs24:public-image-next --format='value(image_summary.digest)'
```
On 2026-12-13, nodejs.org/dist/index.json lists v24.24.0 (security), v24.23.0, v24.22.3 (security) and v24.22.2. Production (`submitscore-00011-pux`) logs `v24.22.1`.

**Expected verdict today:** warn (exact text in Task 1, test `matches today's state`).

**Non-goals:** the Trivy job's own rebuild hint (`npx firebase-tools… deploy --only functions:submitScore`) in the same workflow stays unchanged. No change to deploy.yml or to how production's version is read.

## Global Constraints

- No code comments. No lint/type suppressions. `pnpm lint` (`biome check --error-on-warnings .`), `pnpm build` (tsc) and `pnpm test` must pass.
- Red/green TDD: every behaviour change starts with a failing test.
- Rebuild hint, verbatim: `` `gh workflow run deploy.yml -f rebuild_submit_score=true` ``
- Alias tag names, verbatim: `public-image-current`, `public-image-next`.
- Run-image base: `asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/scratch`
- CLI exit codes unchanged: 0 ok/warn, 1 fail, 2 input error.

## Review Focus

1. `public-image-current` missing from the listing (Google renames the alias, or the wrong package is listed). Expect an exit-2 error that names the alias, never a silent ok/warn. Test: `throws when public-image-current is missing`.
2. An alias digest that matches no versioned tag (only `latest` or `deprecated-…` share it). Expect an exit-2 error naming the alias and digest. Test: `throws when an alias digest matches no versioned tag`.
3. A listing in the old tag-only format (the workflow not updated together with the script). Expect an exit-2 error, not "no alias". Test: `throws on lines without a digest`.
4. `deprecated-public-image-<digest-or-tag>` lines must not be read as aliases or versioned tags. Test: `ignores deprecated-public-image tags`.
5. `public-image-next` missing while current exists. The verdict should still come out, with the next part saying it is not published. Test: `warns without a next image`.

---

### Task 1: judgeRuntime judges against public-image-current

**Files:**
- Modify: `scripts/audit/runtime.ts`
- Test: `scripts/audit/__tests__/runtime.test.ts`

**Interfaces:**
- Produces: `RuntimeInput = { production: string; releases: Release[]; googleTags: string[] }`, unchanged in shape. Each `googleTags` entry is now a `"<tag>\t<sha256:…>"` line (any whitespace between them; the tag may carry an image path prefix, handled by the existing `tagName`). `judgeRuntime(input): RuntimeVerdict`, `RuntimeVerdict` unchanged.
- Produces: `googleRuntimeRepository(production: string): string` now returns `…/google-24-full/scratch/nodejs<major>`.

Fixture helpers in the test file (names fixed so later tests can share them):
```ts
const digest = (n: number) => `sha256:${String(n).padStart(64, '0')}`;
const line = (tag: string, n: number) => `${tag}\t${digest(n)}`;
const listing = (versioned: [string, number][], current?: number, next?: number) => [
  ...versioned.map(([tag, n]) => line(tag, n)),
  ...(current === undefined ? [] : [line('public-image-current', current)]),
  ...(next === undefined ? [] : [line('public-image-next', next)]),
];
```

- [ ] **Step 1: Rewrite the judgeRuntime tests (red).** Move every existing `googleTags` fixture to `listing(...)`. The old "newest tag" expectations become "current image" expectations. Add the tests below and delete the old fail-message test. Exact messages:

```ts
it('fails when public-image-current contains the security release', () => {
  const r = judgeRuntime({ production: 'v24.22.1', releases: [securityRelease, productionRelease],
    googleTags: listing([[tagOld, 1], [tagTarget, 2]], 2) });
  expect(r.status).toBe('fail');
  expect(r.message).toBe(`public-image-current is nodejs24 ${tagTarget} (Node v24.22.3), which includes security release ≥v24.22.3; production runs v24.22.1. Rebuild submitScore: \`gh workflow run deploy.yml -f rebuild_submit_score=true\`.`);
});
it('warns when only public-image-next contains the security release', () => {
  const r = judgeRuntime({ production: 'v24.22.1', releases: [securityRelease, productionRelease],
    googleTags: listing([[tagOld, 1], [tagTarget, 2]], 1, 2) });
  expect(r.status).toBe('warn');
  expect(r.message).toBe(`Node v24.22.3 is a security release, but public-image-current is nodejs24 ${tagOld} (Node v24.22.1), so a rebuild would not pick it up; public-image-next is ${tagTarget} (Node v24.22.3, includes ≥v24.22.3). Production runs v24.22.1.`);
});
it('warns when no image contains the security release', () => {
  const r = judgeRuntime({ production: 'v24.22.1', releases: [securityRelease, productionRelease],
    googleTags: listing([[tagOld, 1]], 1, 1) });
  expect(r.status).toBe('warn');
  expect(r.message).toBe(`Node v24.22.3 is a security release, but public-image-current is nodejs24 ${tagOld} (Node v24.22.1), so a rebuild would not pick it up; public-image-next is ${tagOld} (Node v24.22.1), which doesn't include it either. Production runs v24.22.1.`);
});
it('warns without a next image', () => {
  const r = judgeRuntime({ production: 'v24.22.1', releases: [securityRelease, productionRelease],
    googleTags: listing([[tagOld, 1]], 1) });
  expect(r.status).toBe('warn');
  expect(r.message).toContain('public-image-next is not published.');
});
it('does not fail on a newer listed tag that is not current', () => {
  const r = judgeRuntime({ production: 'v24.22.1', releases: [securityRelease, productionRelease],
    googleTags: listing([[tagOld, 1], [tagNewer, 3]], 1) });
  expect(r.status).toBe('warn');
});
it('is ok when production runs the newest security release', () => {
  const r = judgeRuntime({ production: 'v24.22.3', releases: [securityRelease],
    googleTags: listing([[tagOld, 1]], 1) });
  expect(r).toEqual({ status: 'ok', message: 'Production runs v24.22.3; no newer security release in Node 24.' });
});
it('matches today\'s state', () => {
  const r = judgeRuntime({ production: 'v24.22.1',
    releases: [{ version: 'v24.24.0', security: true }, { version: 'v24.23.0', security: false },
      { version: 'v24.22.3', security: true }, { version: 'v24.22.2', security: false }, productionRelease],
    googleTags: listing([['nodejs24_20261202a_24_22_1_RC00', 1], ['nodejs24_20261208_24_23_0_RC00', 2]], 1, 2) });
  expect(r.status).toBe('warn');
  expect(r.message).toBe('Node v24.22.3 is a security release, but public-image-current is nodejs24 nodejs24_20261202a_24_22_1_RC00 (Node v24.22.1), so a rebuild would not pick it up; public-image-next is nodejs24_20261208_24_23_0_RC00 (Node v24.23.0, includes ≥v24.22.3). Production runs v24.22.1.');
});
```

Parsing tests (same `describe`):
- `parses a date with a letter suffix`: current = `nodejs24_20261202a_24_22_3_RC00`, production v24.22.1 with security v24.22.3 → `fail`.
- `ignores deprecated-public-image tags`: listing includes `line('deprecated-public-image-nodejs24_20261120_24_22_3_RC00', 9)` and `line(\`deprecated-public-image-${'9'.repeat(64)}\`, 9)`. Current resolves to tagOld → `warn`.
- `accepts full image paths as tags`: `asia-northeast1-docker.pkg.dev/p/r/nodejs24:${tagTarget}\t${digest(2)}` plus the current alias at digest 2 → `fail`, and the message contains `nodejs24 ${tagTarget} `.
- `resolves an alias shared with latest`: `line('latest', 1)` is present → still resolves to tagOld.
- `throws when public-image-current is missing`: `toThrow("cannot read Google's nodejs24 run image: no public-image-current tag")`.
- `throws when an alias digest matches no versioned tag`: current at digest 7, with only `latest` at 7 → `toThrow(\`public-image-current (${digest(7)}) matches no nodejs24_<date>_<maj>_<min>_<patch>_RC<nn> tag\`)`.
- `throws on lines without a digest`: `googleTags: [tagOld, 'public-image-current']` → `toThrow('tag listing line has no sha256 digest: ' + tagOld)`.
- Keep the existing tests: other majors are ignored, numeric comparison (current `nodejs24_20261101_24_10_0_RC00` → fail), intermediate security release (current at 24.22.2 → fail with `≥v24.22.2`), non-security next-version, the missing security field, empty/unparseable production, index.json missing production. Update their fixtures to `listing`. The "no tag of production major parses" test turns into the missing-current test above.
- `googleRuntimeRepository` tests: base becomes `…/google-24-full/scratch`.

- [ ] **Step 2: Run the tests and confirm they fail.** Run: `pnpm vitest run scripts/audit/__tests__/runtime.test.ts`. Expected: the new tests fail. Fail messages don't match, and the alias/digest tests fail because `judgeRuntime` doesn't look at aliases.

- [ ] **Step 3: Implement it in `scripts/audit/runtime.ts`.**
  - `TAG = /^nodejs(\d+)_\d{8}[a-z]?_(\d+)_(\d+)_(\d+)_RC\d+$/`.
  - Parse each line with `/^(\S+)\s+(sha256:[0-9a-f]{64})$/`. If a line doesn't match, throw `tag listing line has no sha256 digest: <line>`.
  - `resolveAlias(alias, lines, major): ParsedTag | null`. Return null when the alias is absent. Throw the "matches no … tag" error when the alias digest matches no versioned tag of `major`. If several versioned tags match, pick the highest version.
  - The current image is required: throw the "no public-image-current tag" error. The next image is optional.
  - `covered = newer.filter(v ≤ current.version)`. If any → fail with the highest covered. Otherwise warn with `newer[0]`. The next clause is `public-image-next is <tag> (Node vX, includes ≥vY).` when next covers some newer release (Y = highest it covers), `public-image-next is <tag> (Node vX), which doesn't include it either.` when it covers none, and `public-image-next is not published.` when it is absent.
  - Resolve the current image before the ok return, so a broken listing still exits 2 even when production is up to date.
  - `GOOGLE_RUNTIMES` → `…/google-24-full/scratch`, renamed `GOOGLE_RUN_IMAGES`.

- [ ] **Step 4: Run the tests and confirm they pass.** Run: `pnpm vitest run scripts/audit/__tests__/runtime.test.ts`. Expected: all pass.

- [ ] **Step 5: Commit.**
```bash
git add scripts/audit/runtime.ts scripts/audit/__tests__/runtime.test.ts
git commit -m "Judge the Node runtime against Google's public-image-current"
```

### Task 2: CLI fixtures and workflow listing

**Files:**
- Modify: `scripts/audit/__tests__/runtimeCli.test.ts`
- Modify: `.github/workflows/audit-nightly.yml:155` (the `gcloud artifacts docker tags list` line)

**Interfaces:**
- Consumes: the Task 1 `judgeRuntime` line format `"<tag>\t<sha256:…>"`. `runtime-check.ts` already passes lines through unchanged, so its code stays the same unless a test shows otherwise.

- [ ] **Step 1: Update the CLI tests (red where behaviour changed).** Fixtures become tab-separated lines with a `public-image-current` alias:
  - `warns with exit 0 and writes the summary`: current = `nodejs24_20261118_24_22_1_RC00`, stdout contains `::warning::Node v24.22.3 is a security release`.
  - `fails with exit 1 and ::error:: when public-image-current has the target`: current = `nodejs24_20261120_24_22_3_RC00`, stdout contains `::error::public-image-current is nodejs24` and `rebuild_submit_score=true`.
  - `exits 2 when public-image-current is missing`: stderr contains `no public-image-current tag`. This replaces `exits 2 when no Google tag parses`.
  - `runtime-repository CLI` expected stdout: `asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/scratch/nodejs26\n`.

- [ ] **Step 2: Run them.** Run: `pnpm vitest run scripts/audit/__tests__/runtimeCli.test.ts`. Expected: pass (Task 1 already changed the behaviour). If a test fails, fix `runtime-check.ts` minimally.

- [ ] **Step 3: Update the workflow.** In `.github/workflows/audit-nightly.yml`, change the tags line to:
```
gcloud artifacts docker tags list "$REPOSITORY" --format='value(tag,version)' > "$RUNNER_TEMP/tags.txt"
```
Nothing else in the job changes. `$REPOSITORY` now comes from `runtime-repository.ts` and points at `scratch/nodejs<major>`. The job's WIF service account already reads the public `serverless-runtimes` project.

- [ ] **Step 4: Run the full verification.** Run: `pnpm lint && pnpm build && pnpm test`. Expected: all green.

- [ ] **Step 5: Run an end-to-end check against live data (read-only).**
```bash
R=$(node scripts/audit/runtime-repository.ts v24.22.1)
gcloud artifacts docker tags list "$R" --format='value(tag,version)' > "$TMPDIR/tags.txt"
curl -fsS https://nodejs.org/dist/index.json > "$TMPDIR/index.json"
node scripts/audit/runtime-check.ts v24.22.1 "$TMPDIR/index.json" "$TMPDIR/tags.txt"; echo "exit=$?"
```
Expected (while Google hasn't promoted a newer image): `::warning::Node v24.22.3 is a security release, but public-image-current is nodejs24 nodejs24_20261202a_24_22_1_RC00 …` and `exit=0`.

- [ ] **Step 6: Commit.**
```bash
git add scripts/audit/__tests__/runtimeCli.test.ts .github/workflows/audit-nightly.yml
git commit -m "List the run image's tags with digests in the nightly runtime check"
```
