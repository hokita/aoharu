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
- **Engines:** firebase-admin 14 and Firestore 9 need Node ≥22. The repo declares `"node": "24"`, and CI, deploy and the nightly runtime check use 24.22.3. Locally it is 24.16.0.
- **uuid:** a throwaway `npm install --package-lock-only` of `firebase-admin ^14.5.1` + `firebase-functions ^7.4.0` (scratchpad, not the repo) contains **no uuid at all** and `npm audit --omit=dev` reports 0. It resolves firestore 9.4.1, storage 8.4.0, google-gax 6.17.0, gaxios 7.3.1/8.3.3, teeny-request 11.1.1, express 5.3.0, @grpc/grpc-js 1.14.7.
- **Deploy:** merging to `main` auto-deploys functions via `deploy.yml` (`npx firebase-tools@15.28.2 deploy --only hosting,functions,firestore:rules`). Cloud Build installs `functions/` from `package.json` ranges (no lockfile in `functions/`), so the image gets the newest admin 14.x / functions 7.x at deploy time. The nightly `deployed-image` Trivy job and `runtime` job cover the image afterwards. No firebase-tools minimum for functions 7 is published.
- **Emulator:** no emulator test exists in the repo and firebase-tools is not a repo dependency. The machine already has a `firebase` CLI 15.22.0 (Volta) and a cached Firestore emulator jar, so running it installs nothing. Whether to use it is a user decision (Task 3).

## Global Constraints

- `firebase-admin` `^14.5.1`, `firebase-functions` `^7.4.0` in `functions/package.json`. Nothing else in either `package.json` changes.
- Keep the existing `pnpm-workspace.yaml` override `'@grpc/grpc-js@<1.13.6': 1.14.7`. Add no uuid override.
- Node stays `"node": "24"`; workflows are not edited.
- No code comments; no lint/type suppressions; no global installs; no `npx` for tools outside the repo.
- Never print or commit project IDs, secrets or emails. The emulator uses the offline project ID `demo-aoharu`.
- Commits and PR text in English. Do not push or open a PR until the user says so.

## Review Focus

1. A missing leaderboard doc (`snap.data()` returns `undefined`) must still create a one-entry board. Pinned in Task 1.
2. A non-qualifying score must not write (`tx.set` not called). Pinned in Task 1.
3. A validation failure must reach the client as HTTP 400 `INVALID_ARGUMENT` with the same message through express 5. Pinned in Task 3 (emulator), since `.run()` skips the HTTP layer.
4. The deploy manifest must keep region `asia-northeast1`, `maxInstances: 1` and a callable trigger. If it drifted, the function would move region or lose its cost cap. Pinned in Task 1 via `__endpoint`.
5. Module load must still log `runtime` exactly once, or the nightly runtime check fails. The existing `index.test.ts` covers this and must stay green unchanged.

---

### Task 1: Pin current `submitScore` behaviour on admin 13 / functions 6

**Files:**
- Create: `functions/src/__tests__/submitScore.test.ts`

**Interfaces:**
- Consumes: `submitScore` from `../index` (a `CallableFunction` with `.run(request)` and `.__endpoint`), and `TOP_N`, `Entry` from `../core`.
- Produces: a test file that Task 2 must keep green **without edits**.

Mock `firebase-admin/app` (`initializeApp: vi.fn()`) and `firebase-admin/firestore` (`getFirestore: vi.fn(() => fakeDb)`) with `vi.hoisted`, as `index.test.ts` does. `fakeDb.collection(name).doc(id)` returns `{ path: \`${name}/${id}\` }`. `fakeDb.runTransaction(fn)` calls `fn(tx)` with `tx.get = vi.fn(async () => ({ data: () => stored }))` and `tx.set = vi.fn()`, and returns `fn`'s result. Freeze `Date.now` with `vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)`. Invoke through `submitScore.run({ data } as never)`.

- [ ] **Step 1: Write the tests**

```ts
it('initializes the default app and database with no arguments', ...)
  expect(initializeApp).toHaveBeenCalledWith(); expect(getFirestore).toHaveBeenCalledWith();
it('declares asia-northeast1, maxInstances 1 and a callable trigger', ...)
  expect(submitScore.__endpoint).toMatchObject({ region: ['asia-northeast1'], maxInstances: 1, callableTrigger: {} });
it.each([
  [{ gameKey: 'cat', score: 3, name: 'a' }, 'unknown game'],
  [{ gameKey: 'bird', score: 0, name: 'a' }, 'invalid score'],
  [{ gameKey: 'bird', score: 3, name: '' }, 'invalid name'],
])('rejects %o with invalid-argument "%s" before touching Firestore', ...)
  await expect(run(data)).rejects.toMatchObject({ code: 'invalid-argument', message });
  expect(runTransaction).not.toHaveBeenCalled();
it('creates the board when the document does not exist', ...)
  stored = undefined → result { qualified: true, entries: [{ name: 'とり', score: 3, at: 1_700_000_000_000 }] };
  tx.get called with { path: 'leaderboards/bird' }; tx.set called once with ({ path: 'leaderboards/bird' }, { entries: result.entries }).
it('does not write when the score does not reach the top five', ...)
  stored = { entries: five entries scored 50..10 } and score 5 → qualified false; tx.set not called; entries equal stored.
it('rejects a missing request body as unknown game', ...)
  run(undefined) rejects with { code: 'invalid-argument', message: 'unknown game' }.
```

- [ ] **Step 2: Run on the current versions**

Run: `pnpm install --frozen-lockfile && pnpm exec vitest run functions/src/__tests__`
Expected: all tests PASS on firebase-admin 13.10.0 / firebase-functions 6.6.0. These are characterization tests, so green is the expected result.

- [ ] **Step 3: Prove the tests bite**

Temporarily change `tx.set(ref, { entries: result.entries })` to `tx.set(ref, { entries: [] })` and `REGION` to `'us-central1'`. Run the same command. Expected: the "creates the board" and "declares asia-northeast1" tests FAIL. Revert with `git checkout functions/src/index.ts`, then confirm `git diff --stat functions/src/index.ts` is empty.

- [ ] **Step 4: Lint and typecheck**

Run: `pnpm lint && pnpm --dir functions run build`
Expected: both exit 0 (the tsconfig excludes `src/__tests__`, so the build only proves `index.ts` still compiles).

- [ ] **Step 5: Commit**

```bash
git add functions/src/__tests__/submitScore.test.ts
git commit -m "Pin submitScore's Firestore and callable behaviour before the firebase-admin bump"
```

### Task 2: Bump firebase-admin to 14 and firebase-functions to 7

**Files:**
- Modify: `functions/package.json` (the two dependency ranges only)
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 1's tests (unchanged).
- Produces: a lockfile with no `uuid@` entry.

- [ ] **Step 1: Bump**

Run: `pnpm --dir functions add firebase-admin@^14.5.1 firebase-functions@^7.4.0`
Expected: `functions/package.json` shows `"firebase-admin": "^14.5.1"` and `"firebase-functions": "^7.4.0"`, and pnpm prints no unmet-peer warning for firebase-admin.

- [ ] **Step 2: Check lockfile scope and uuid**

Run: `git diff --stat; grep -c '^  uuid@' pnpm-lock.yaml; pnpm why uuid -r`
Expected: only `functions/package.json` and `pnpm-lock.yaml` changed. The grep prints `0` and `pnpm why` finds nothing. Root `package.json` deps (`firebase`, `phaser`, the toolchain) still resolve to the same versions: `git diff pnpm-lock.yaml | grep -E '^[-+]  (firebase|phaser|vite|vitest|typescript|@biomejs/biome)@'` prints nothing.

- [ ] **Step 3: Run Task 1's tests and the existing startup test unchanged**

Run: `pnpm exec vitest run functions/src/__tests__`
Expected: PASS with no edits to any test file. If anything fails, stop and use superpowers:systematic-debugging. Do not adjust the test to fit.

- [ ] **Step 4: Full CI-equivalent verification**

Run, in order: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm test`, `pnpm run build`, `pnpm --dir functions run build`
Expected: each exits 0, and `pnpm --dir functions run build` emits `functions/lib/index.js`. Delete the build output afterwards if it is not gitignored (`git status` must be clean apart from Task 2's files).

- [ ] **Step 5: Audits at the nightly's level, plus the moderate**

Run: `pnpm audit --prod --audit-level high; pnpm audit --audit-level high; pnpm audit --prod`
Expected: the first two exit 0. The third shows **no** GHSA-w5hq-g745-h8pq (ideally "No known vulnerabilities found"). Record any remaining advisory in the PR body.

- [ ] **Step 6: Commit**

```bash
git add functions/package.json pnpm-lock.yaml
git commit -m "Upgrade firebase-admin to 14.5 and firebase-functions to 7.4 to drop uuid 9 (GHSA-w5hq-g745-h8pq)"
```

### Task 3: Emulator smoke test of the callable HTTP protocol (needs the user's OK)

Only run this if the user approves using the already-installed `firebase` CLI 15.22.0 and its cached emulator jar. Otherwise skip it and record the gap in the PR body. Nothing is committed. The scripts live in the scratchpad.

**Files:** none in the repo.

- [ ] **Step 1: Baseline on the pre-bump commit**

In a temporary worktree at the commit before Task 2 (`git worktree add <scratch>/base HEAD~1`, then `pnpm install --frozen-lockfile` and `pnpm --dir functions run build` there), run:
`firebase emulators:exec --only functions,firestore --project demo-aoharu '<scratch>/smoke.sh'`
`smoke.sh` POSTs to `http://127.0.0.1:5001/demo-aoharu/asia-northeast1/submitScore` with `Content-Type: application/json` and prints status and body for:
`{"data":{"gameKey":"cat","score":3,"name":"a"}}`, `{"data":{"gameKey":"bird","score":3,"name":"とり"}}`, then the same request again.
Expected: `400 {"error":{"message":"unknown game","status":"INVALID_ARGUMENT"}}`; `200 {"result":{"entries":[…1 entry…],"qualified":true}}`; `200` with 2 entries. Save the output as `baseline.txt`.

- [ ] **Step 2: Same run on the branch**

Build functions on the branch and run the same command. Save the output as `after.txt`.
Expected: `diff baseline.txt after.txt` differs only in the `at` timestamps. Then remove the temporary worktree.

### Task 4: Hand-off

- [ ] **Step 1:** Report the verification output from Task 2 Steps 2–5 (and Task 3, or say it was skipped), and wait for the user before pushing or opening a PR. The PR body must say that merging auto-deploys `submitScore`, and that the first nightly after the deploy (`deployed-image`, `runtime`) is the post-deploy check.

## Out of scope

- Root `firebase` web SDK, `phaser`, the toolchain, and workflow files (including the `firebase-tools@15.28.2` pin in `deploy.yml`).
- Removing the `@grpc/grpc-js` override, which is now inert because 1.14.7 resolves anyway.
- The other repos in the survey (owlet, hamster).
- Post-deploy checks in production (the nightly jobs do them; no GCP access in this task).
