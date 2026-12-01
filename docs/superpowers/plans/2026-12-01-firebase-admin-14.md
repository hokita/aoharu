# firebase-admin 14 Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove uuid GHSA-w5hq-g745-h8pq (moderate, Dependabot alert #13) from the production tree by upgrading `functions/` to firebase-admin 14 and, because of its peer range, firebase-functions 7, with no change in `submitScore` behaviour.

**Architecture:** First add characterization tests that pin every firebase-admin and firebase-functions call site in `functions/src/index.ts` on the current versions. Then bump the two packages and keep those tests green unchanged. Also run an optional emulator smoke test of the HTTP callable protocol before and after the bump.

**Tech Stack:** pnpm 11.18 workspace (`functions` package), TypeScript 5 (CommonJS, `moduleResolution: node`), vitest 4, Biome, Cloud Functions 2nd gen (Cloud Run) on `nodejs24`.

**Spec:** No spec doc. Requirements come from the task brief and the aoharu section of the 2026-12-01 audit survey (`/tmp/audit-survey/REPORT.md`, not committed). The findings are summarized below.

## Background (verified 2026-12-01)

- **Premise correction:** `functions/package.json` declares `firebase-admin ^13.0.0` and the lockfile resolves **13.10.0**, not 12. The v13 breaking changes are already absorbed, so this is 13 → 14 only. uuid 9.0.1 comes from `@google-cloud/firestore` 7.11.6 / `@google-cloud/storage` 7.22.0 → google-gax 4 / gaxios 6 / teeny-request 9 (three lockfile dependents). firebase-admin 13.10.0 itself already dropped uuid.
- **Call sites** (the only file importing either SDK is `functions/src/index.ts`; `src/` uses the web `firebase` SDK and is unaffected):
  - `firebase-admin/app`: `initializeApp()` with no args (ADC on Cloud Run).
  - `firebase-admin/firestore`: `getFirestore()` (default database), `db.collection('leaderboards').doc(gameKey)`, `db.runTransaction`, `tx.get(ref)`, `snap.data()`, `tx.set(ref, { entries })`.
  - `firebase-functions`: root `logger.info`; `firebase-functions/v2/https`: `onCall({ region: 'asia-northeast1', maxInstances: 1 }, handler)` and `HttpsError`.
  - Not used: Auth, Storage, Messaging, Database, Remote Config, Instance ID.
- **firebase-admin 14 breaking changes** (official release notes, v14.0.0): Node ≥22; legacy namespace (`admin.firestore()`) removed; Instance ID API removed; legacy FCM types removed; build target ES2021. In 14.4.0, Firestore moved to v9 and Storage to v8 (majors inside a minor). Effect here: we use only modular subpath imports, Node 24, and no Instance ID or FCM, so **no source change is expected**. Firestore 8.0.0 breaking changes (Node 18; `WithFieldData`/`PartialWithFieldData` typing) and 9.0.0 (Node 22; gapic split into `@google-cloud/firestore-api`) touch none of our calls. Release notes say nothing about changes to `initializeApp()`, `runTransaction`, `Transaction.get/set` or `data()`. The tests in Task 1 pin these anyway.
- **firebase-functions:** 6.6.0's peer range is `^11.10.0 || ^12 || ^13`. The first release that accepts `^14.0.0` is **7.3.0**; latest is **7.4.0**. v7.0.0 breaking changes: Node ≥18; `functions.config()` removed; TS 5 / ES2022; emulator 500 on unhandled `onRequest` errors; v1 `Event` renamed `LegacyEvent`. None are used here. Its internal express moves 4 → 5 (`express ^5.2.1`), which is the path callable requests take. `.run()` on `onCall` exists in 6.6.0 and 7.4.0. The root import maps to `lib/v2` and exports `logger` in both. firebase-admin 14 and firebase-functions 7 ship `typesVersions` for `app`, `firestore`, `v2/https` and `logger`, so `moduleResolution: node` keeps working.
- **Engines:** firebase-admin 14 and Firestore 9 need Node ≥22. The repo declares `"node": "24"`, and since #91 CI tests functions on Node 24 while the rest runs on 26.13.1.
- **uuid:** a throwaway `npm install --package-lock-only` of `firebase-admin ^14.5.1` + `firebase-functions ^7.4.0` (scratchpad, not the repo) contains **no uuid at all** and `npm audit --omit=dev` reports 0. It resolves firestore 9.4.1, storage 8.4.0, google-gax 6.17.0, gaxios 7.3.1/8.3.3, teeny-request 11.1.1, express 5.3.0, @grpc/grpc-js 1.14.7.
- **Deploy:** merging to `main` auto-deploys functions via `deploy.yml` (`npx firebase-tools@15.28.2 deploy --only hosting,functions,firestore:rules`). Cloud Build installs `functions/` from `package.json` ranges (no lockfile in `functions/`), so the image gets the newest admin 14.x / functions 7.x at deploy time. The nightly `deployed-image` Trivy job and `runtime` job cover the image afterwards. No firebase-tools minimum for functions 7 is published.
- **Emulator:** no emulator test exists in the repo and firebase-tools is not a repo dependency. The machine already has a `firebase` CLI 15.22.0 (Volta) and a cached Firestore emulator jar, so running it installs nothing. The user approved using it (see Decisions).


## Decisions (user, 2026-12-02)

- firebase-admin `^14.5.1` and firebase-functions 6 → 7 (`^7.4.0`) are accepted. Pin current behaviour (admin 13.10.0 / functions 6.6.0) before the bump.
- Emulator tests run in CI on every PR. Add them as a CI job with no new package dependencies; the job uses the same `npx firebase-tools@15.28.2` that `deploy.yml` already uses. Locally, use the Volta-installed `firebase` CLI with the offline project `demo-aoharu`.
- Keep the `@grpc/grpc-js` override. It is not a no-op: the web `firebase` SDK still pulls `@grpc/grpc-js ~1.9.0`, which the override lifts to 1.14.7 (found during Task 3; the user chose to keep it).
- Functions stay on `nodejs24`. After #91, CI and local dev use Node 26.13.1, and the `functions-prod-node` job tests functions on 24.
- cross-spawn is out of scope (separate PRs). Execution is native, with one review at the end.
- If a pinned test shows that a source change is needed during the bump, stop and ask.

## Global Constraints

- `firebase-admin` `^14.5.1`, `firebase-functions` `^7.4.0` in `functions/package.json`. Keep the `@grpc/grpc-js` override in `pnpm-workspace.yaml`. Add no uuid override.
- Node stays `"node": "24"` for functions.
- No code comments; no lint/type suppressions; no global installs; no `npx` on the local machine.
- Never print or commit project IDs, secrets or emails. Emulator runs use `demo-aoharu`.
- Commits and PR text in English. Push and open a PR to `main`. Never merge or post comments.

## Review Focus

1. A missing leaderboard doc (`snap.data()` returns `undefined`) must still create a one-entry board. Pinned in Task 1 and Task 2.
2. A non-qualifying score must not write. Pinned in Task 1 and Task 2.
3. Validation errors must reach the client as HTTP 400 `INVALID_ARGUMENT` with the same message through express 5. Malformed requests (wrong method, no `data`) must keep their status codes. Pinned in Task 2.
4. The deploy manifest must keep region `asia-northeast1`, `maxInstances: 1` and a callable trigger. Pinned in Task 1 via `__endpoint`.
5. Module load must still log `runtime` exactly once. The existing `index.test.ts` covers this.

---

### Task 1: Pin `submitScore` with unit tests on admin 13 / functions 6

**Files:** Create `functions/src/__tests__/submitScore.test.ts`

Mock `firebase-admin/app` and `firebase-admin/firestore` with `vi.hoisted`, as `index.test.ts` does. `getFirestore` returns a fake db whose `collection(n).doc(id)` is `{ path: \`${n}/${id}\` }` and whose `runTransaction(fn)` runs `fn(tx)` with spy `tx.get` / `tx.set`. Freeze `Date.now` at `1_700_000_000_000` and invoke `submitScore.run({ data } as never)`.

- [ ] Tests: `initializeApp()` and `getFirestore()` are called with no args. `__endpoint` matches `{ region: ['asia-northeast1'], maxInstances: 1, callableTrigger: {} }`. The three validation errors (`unknown game`, `invalid score`, `invalid name`) reject with `invalid-argument` before any transaction. A missing doc creates a one-entry board and calls `tx.set(ref, { entries })` on `leaderboards/bird`. A score below a full board returns `qualified: false` and does not call `tx.set`. A missing body rejects as `unknown game`.
- [ ] `pnpm exec vitest run functions/src` passes on the current versions. Break `tx.set`'s argument and `REGION` temporarily; the related tests must FAIL. Then revert.
- [ ] `pnpm lint`, `pnpm --dir functions run build`. Commit.

### Task 2: Pin the HTTP callable protocol against the emulators, and run it in CI

**Files:**
- Create: `functions/src/__tests__/submitScore.emulator.ts` (outside the default `*.test.ts` glob, so `pnpm test` skips it; excluded from the functions `tsc` build by the tsconfig)
- Create: `vitest.emulator.config.ts` (`include: ['functions/src/__tests__/**/*.emulator.ts']`)
- Modify: `package.json` (`"test:emulator": "vitest run --config vitest.emulator.config.ts"`)
- Modify: `.github/workflows/ci.yml` (new `functions-emulator` job)
- Modify: `README.md` (one line for `pnpm test:emulator`)

The test reads `FUNCTIONS_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST` and `GCLOUD_PROJECT`, which `emulators:exec` sets, and fails fast if they are missing. `beforeEach` clears the Firestore emulator with `DELETE /emulator/v1/projects/<project>/databases/(default)/documents`. Each test POSTs JSON to `/<project>/asia-northeast1/submitScore` with `fetch`.

- [ ] Tests (exact bodies taken from the pre-bump baseline run):
  - Unknown game returns 400 `{ error: { message: 'unknown game', status: 'INVALID_ARGUMENT' } }`. The same holds for `invalid score` and `invalid name`.
  - The first valid score returns 200 `{ result: { qualified: true, entries: [{ name: 'とり', score: 3, at: <number> }] } }`. The Firestore REST document `leaderboards/bird` then holds one entry, with `score` as `integerValue '3'`.
  - Six scores (50, 40, 30, 20, 10, then 5): the last returns `qualified: false` with five entries, and the stored doc keeps five.
  - Malformed requests (GET, a POST without `data`, `text/plain`) keep the status and error body the baseline shows.
- [ ] Run `firebase emulators:exec --only functions,firestore --project demo-aoharu "pnpm test:emulator"` after `pnpm --dir functions run build`. Everything passes on the pre-bump versions. A temporary `REGION`/`tx.set` break makes it FAIL; revert.
- [ ] CI job `functions-emulator`: checkout, pnpm, setup-node on `functions/package.json` (Node 24), `pnpm install --frozen-lockfile`, `pnpm --dir functions run build`, Java 21 from the runner image (`JAVA_HOME_21_X64`), then `npx firebase-tools@15.28.2 emulators:exec --only functions,firestore --project demo-aoharu "pnpm test:emulator"`. Reuse the SHA-pinned actions already in `ci.yml`; `check_action_pins.py` must still pass.
- [ ] `pnpm lint`, `pnpm test` (does not pick up `.emulator.ts`). Commit.

### Task 3: Bump firebase-admin to 14 and firebase-functions to 7

**Files:** `functions/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`

- [ ] Capture the raw emulator responses on the pre-bump build to `<scratch>/baseline.txt`, using a curl script in the scratchpad.
- [ ] `pnpm --dir functions add firebase-admin@^14.5.1 firebase-functions@^7.4.0`; keep `functions/package.json`'s compact formatting so only the two ranges change.
- [ ] The lockfile has no `uuid@` entry, no `@grpc/grpc-js` below 1.13.6, and no unmet peer for firebase-admin. Root deps are unchanged.
- [ ] Task 1 and Task 2 tests pass **without edits**, on Node 26 and on Node 24 (functions). If one fails, stop and tell the user.
- [ ] The raw emulator responses diff against the baseline only in `at`.
- [ ] Everything CI runs: install (frozen), lint, test, build, functions build, functions tests on Node 24, emulator tests, action-pin checker tests and check. Audits: `pnpm audit --prod --audit-level high`, `pnpm audit --audit-level high`, and `pnpm audit --prod` with no GHSA-w5hq-g745-h8pq. Commit.

### Task 4: PR

- [ ] Push and open a PR to `main`. The body covers: the uuid advisory and chain; the two majors and why; that no source change was needed; tests added; check results; the auto-deploy on merge; the post-deploy check (deploy job green; manual or nightly `deployed-image` and `runtime` jobs; a score submission in the live game); and rollback via `git revert <merge sha>` on `main`, which redeploys the previous versions.

## Out of scope

- websocket-driver (GHSA-v36f-rjg3-3v46 and four others, published 2026-12-01, on `main` too): fixed separately across repos. `audit-prod` stays red until that fix merges.
- cross-spawn, the root `firebase` web SDK, `phaser`, the toolchain, and `deploy.yml`'s firebase-tools pin.
- Other repos in the survey.
