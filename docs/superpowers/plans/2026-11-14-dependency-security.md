# Dependency Security (prod deps + Node.js runtime) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Clear the patch/minor-fixable production advisories in aoharu (root browser bundle + `functions/` Cloud Function) and make sure the patched versions actually run in production.
- Move every Node.js runtime aoharu uses (production function, CI, local) to **24.22.3**, the fixed 24.x line from the 2026-11-11 Node.js security release.

**Architecture:**
- **Libraries:** a `pnpm-lock.yaml` refresh within the existing semver ranges; no `package.json` changes and no permanent overrides. The functions fix only reaches production when Cloud Build rebuilds the function, and `firebase deploy` skips an unchanged function (details below), so the plan includes one forced functions deploy plus checks.
- **Node in CI:** pin setup-node to `24.22.3` in both workflows.
- **Node in production:** Google manages it and nothing in the repo can pin it. The plan watches for Google's 24.22.3 runtime image, confirms the function picked it up, and adds one startup log line that proves the version.

**Tech Stack:** pnpm 11.18.0 workspace (root + `functions`), Vite, Vitest, Biome, firebase-tools 15.28.2 (pinned in `.github/workflows/deploy.yml`), Cloud Functions v2 `submitScore` (region `asia-northeast1`, project `aoharu-34d5b0`), backed by Cloud Run service `submitscore`.

**Spec:**
- Audit reports, aoharu sections: `/private/tmp/claude-501/-Users-hokita-ghq-github-com-hokita-orch/f7be1767-ea7c-4ee6-b96d-13a1a4575d88/scratchpad/node-audit.md` and `.../node-audit-libs.md`.
- Node runtime report: `.../node-runtime.md` (same directory). Advisory: nodejs.org/en/blog/vulnerability/november-2026-security-releases. Fixed versions: v22.23.5, v24.22.3, v26.13.1.

## Node.js runtime: verified state (2026-11-14)

| Layer | Now | Target | How |
|---|---|---|---|
| Production: `submitScore` → Cloud Run `submitscore` | Managed `nodejs24`, inferred **24.22.1**. Annotations: `run.googleapis.com/build-enable-automatic-updates: "true"`, `runtimeClassName: run.googleapis.com/linux-base-image-update`, base `asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24`. Revision `submitscore-00005-cop` (2026-08-30). | 24.22.3 | Google publishes the image, then the automatic base update applies it. **Nothing to pin in the repo** (`engines.node` accepts a major only). Tasks 5 and 6 |
| Base image tags (checked today with `gcloud artifacts docker tags list`) | `public-image-current` = `latest` = `nodejs24_20261022_24_22_1_RC01`. `public-image-next` = `nodejs24_20261110_24_22_1_RC00`. **No `24_22_3` tag exists.** | A `nodejs24_*_24_22_3_*` tag becomes `public-image-current` | Watch it (Task 6) |
| CI: `.github/workflows/ci.yml:26`, `deploy.yml:49` | `node-version: '24'` (floating) | `'24.22.3'` | Pin (Task 3). This fits the repo: it is the only place a Node version is chosen, and there is no `.nvmrc`, `.node-version` or volta pin |
| `functions/package.json` `engines.node` | `"24"` | unchanged | Cloud Functions only accepts the major version |
| Local Mac (Volta default) | 24.16.0 | 24.22.3 | `volta install node@24.22.3`, outside the repo (Task 3, Step 4) |

**Exposure (low):** `functions/src` has no `createServer`, `node:https|http2|tls`, `flushHeaders`, `SNICallback`, `https.Agent` or `*_PROXY` (grep today). The container only sees cleartext HTTP/1.1 behind Google Front End. The High server-side CVEs (123864/123863/126051) are not reachable. What remains is client-side code (firebase-admin/gRPC, undici) and the llhttp/undici fixes that have no CVE ID. That is why this plan waits for Google rather than leaving managed auto-update.

**Why the revision can't prove the version:** with automatic base updates, the base is swapped in at instance start. The revision records only the app image digest (`submit_score@sha256:225fdf49…`), and that app image isn't readable from the registry. So there is no `NODE_VERSION` to read, unlike the Docker-based Cloud Run services. The proof is a startup log of `process.version` (added in Task 4, read in Task 6).

## Re-verification against the current lockfile (2026-11-14)

`git fetch`: `origin/main` = `afa7e0f` = this branch's HEAD. Every installed version the audit reported still matches `pnpm-lock.yaml`:

| library | installed (lockfile) | parent and its range | latest in range | target | how |
|---|---|---|---|---|---|
| proxy-addr | 2.0.7 | express 4.22.2 `~2.0.7` | 2.0.8 | **2.0.8** | lockfile refresh |
| body-parser | 1.20.6 | express `~1.20.5` | 1.20.9 | **1.20.9** | lockfile refresh |
| qs | 6.15.3 | express 4.22.2 `~6.15.1` (**blocks the fix**); express 4.22.3 and body-parser 1.20.9 `~6.16.0` | 6.16.2 | **6.16.2** | parent bump: express 4.22.2 → 4.22.3 (in firebase-functions 6.6.0's `^4.21.0`), also via lockfile refresh |
| @grpc/grpc-js (functions) | 1.14.4 | google-gax 4.6.1 `^1.10.9` | 1.14.7 | **1.14.7** | lockfile refresh |
| fast-xml-parser | 5.11.1 | @google-cloud/storage 7.22.0 `^5.3.4` | 5.12.1 | **5.12.1** | lockfile refresh |
| re2js (browser bundle) | 2.8.6 | @firebase/firestore 4.17.1 `^2.8.3` | 2.10.0 | **2.10.0** (floor 2.8.7) | lockfile refresh. A refresh takes the newest version in range, 2.10.0. Accept it; the fixed floor is 2.8.7 |

Direct deps keep their resolved versions (firebase 12.18.0, firebase-functions 6.6.0, firebase-admin 13.10.0). Only the transitive packages listed above move.

## Deploy caveat (verified): the functions fix does not reach production by itself

Checked in the firebase-tools 15.28.2 source (`lib/deploy/functions/prepareFunctionsUpload.js`, `release/planner.js`):

1. **The upload is `functions/` only.** `firebase.json` sets `"source": "functions"`, and the archive is `readdirRecursive(sourceDir)` minus `node_modules`. `functions/` has no lockfile, and the root `pnpm-lock.yaml` is not uploaded. Cloud Build's Node buildpack therefore runs `npm install` against the `^` ranges in `functions/package.json` and resolves whatever is newest **when the function is built**. The lockfile does not control production.
2. **An unchanged function is skipped.** The planner skips an endpoint when `want.hash === have.hash`, and that hash is taken over the uploaded `functions/` archive. A change to the root lockfile alone leaves the hash the same, so the CI deploy that this PR triggers logs "Skipping the deploy of unchanged functions." **Production keeps the image from its last real build.** That image may hold the vulnerable versions, depending on when it was built.

**How the plan gets the fix to production:** after merge, force **one** functions rebuild with `FUNCTIONS_DEPLOY_UNCHANGED=true` (Task 5). A fresh `npm install` today resolves every target in the table above, because each one is the newest version in its range. The lockfile refresh is still needed: it is what CI, the tests, local dev and the Hosting bundle use. A durable fix is out of scope and listed under "Later": either ship a lockfile inside `functions/` or add npm `overrides` floors to `functions/package.json`.

## Global Constraints

- No major upgrades. No changes to `package.json` or `functions/package.json` dependency ranges.
- No permanent `overrides` (in `pnpm-workspace.yaml` or `package.json`). The library diff is `pnpm-lock.yaml` only.
- Node target: exactly `24.22.3` (fixed in the 2026-11-11 release). CI pins this exact string. Production cannot be pinned (managed `nodejs24` with automatic base updates); do not turn auto-update off.
- Every deploy and functions build in this plan needs the user's gcloud/firebase login. Ask before running them.
- Dev-only tooling advisories (vite, vitest, esbuild, tinypool, @vitest/mocker, source-map-js) are out of scope.
- Use pnpm 11.18.0 (`packageManager`) and Node 24, as CI does.
- Work in this worktree on `fix/dependency-security`. Don't touch the shared main checkout.

## Review Focus

1. **The functions deploy is skipped as "unchanged".** A lockfile-only change doesn't change the function's hash. Task 4's `functions/src` change makes this PR's deploy rebuild it anyway. Check Task 5, Step 1 for "Skipping", and fall back to the forced deploy.
2. **The re2js minor jump (2.8.6 → 2.10.0) changes the Firestore client's regex engine in the shipped bundle.** Smoke-test the Firestore paths in the built site (Task 2, Step 6).
3. **`pnpm update` with transitive names can leave a duplicate old copy** (for example qs 6.15.3 still pinned by a stale express). Check with `pnpm why` per package, not just with the audit totals.
4. **Express 4.22.3 + qs 6.16 in `submitScore` request parsing.** The callable's body parsing must still work. Check it with the emulator call in Task 2.
5. **A lockfile refresh might pull an unrelated package to a release only hours old.** Review the `pnpm-lock.yaml` diff: only the packages in the table (plus their own new sub-dependencies) should change.
6. **Calling the runtime fixed too early.** Merging the CI pin fixes CI only. Production is fixed only after the `24_22_3` tag is `public-image-current` **and** the function logs `node=v24.22.3` (Task 6). Until then, report production as "24.22.1, waiting on Google".

---

### Task 1: Baseline the audit

**Files:** none modified. Outputs go to `$SCRATCH`, the session scratchpad directory. Set `SCRATCH=<scratchpad path>` before you start.

- [ ] **Step 1: Install from the current lockfile**

Run: `pnpm install --frozen-lockfile`
Expected: succeeds with no lockfile change (`git status` clean).

- [ ] **Step 2: Record the prod audit baseline**

Run: `pnpm audit --prod --json > "$SCRATCH/audit-before.json"; pnpm audit --prod`
Expected: the findings list proxy-addr 2.0.7, body-parser 1.20.6, @grpc/grpc-js 1.14.4 and 1.9.16, qs 6.15.3, re2js 2.8.6, fast-xml-parser 5.11.1, and uuid 9.0.1. Counts per the audit: critical 1, high 4, moderate 4, low 3.

- [ ] **Step 3: Record the baseline versions**

Run: `pnpm -r why proxy-addr body-parser qs @grpc/grpc-js fast-xml-parser re2js express uuid > "$SCRATCH/why-before.txt"`

### Task 2: Refresh the lockfile within ranges

**Files:**
- Modify: `pnpm-lock.yaml` (only)

- [ ] **Step 1: Update the transitive packages (and express, so qs can move)**

Run: `pnpm -r update express proxy-addr body-parser qs @grpc/grpc-js fast-xml-parser re2js`
Expected: `git diff --stat` shows only `pnpm-lock.yaml`. If a `package.json` changed, revert it (`git checkout -- package.json functions/package.json`) and re-run `pnpm install`.

- [ ] **Step 2: Confirm the resolved versions**

Run: `pnpm -r why express proxy-addr body-parser qs @grpc/grpc-js fast-xml-parser re2js`
Expected: express 4.22.3, proxy-addr 2.0.8, body-parser 1.20.9, qs 6.16.2 (no 6.15.x left), @grpc/grpc-js 1.14.7 under functions and 1.9.16 under root firebase (accepted, see Later), fast-xml-parser 5.12.1, re2js 2.10.0 (no 2.8.6 left).

**Fallback if a package won't move:** add a temporary `overrides:` entry for it in `pnpm-workspace.yaml` (for example `qs: ^6.16.2`) and run `pnpm install`. Then delete the entry and run `pnpm install` again. pnpm keeps the resolution because it still satisfies the original range. The final diff must not contain `overrides`.

- [ ] **Step 3: Check the scope of the lockfile diff**

Run: `git diff pnpm-lock.yaml | grep -E '^[-+]  [^ ]' | sort | uniq`
Expected: only the packages from the table plus their new sub-dependencies. Firebase, firebase-admin, firebase-functions and phaser are unchanged. If anything else moved, find out why before going on.

- [ ] **Step 4: Re-run the prod audit**

Run: `pnpm audit --prod --json > "$SCRATCH/audit-after.json"; pnpm audit --prod`
Expected: no advisories remain for proxy-addr, body-parser, qs, @grpc/grpc-js (functions path), fast-xml-parser or re2js. **Expected to remain:** uuid 9.0.1 (GHSA-w5hq-g745-h8pq) and @grpc/grpc-js 1.9.16 via root `firebase` (GHSA-f596-whhp-79r4, GHSA-m9gg-hp2v-232j). Both are listed under Later.

- [ ] **Step 5: Run the full repo checks (same as CI)**

Run: `pnpm install --frozen-lockfile && pnpm lint && pnpm test && pnpm run build && pnpm --dir functions run build`
Expected: all exit 0. `pnpm test` runs at the repo root; do not run it from a parent directory that contains `.worktrees/`.

- [ ] **Step 6: Check the browser bundle and the function locally**

- `grep -l "re2js\|RE2JS" dist/assets/*.js`: confirms re2js is still bundled. The new version is the one the lockfile pins.
- `pnpm exec firebase emulators:start --only functions,firestore` (or `npx firebase-tools@15.28.2 ...`). Then submit a score from `pnpm dev` with `VITE_EMULATORS=1`: the `submitScore` callable returns success and the Firestore write appears. Also load a game screen that runs a Firestore query to cover the re2js path, and check the console for errors.

- [ ] **Step 7: Commit (the PR opens after Task 4; repo flow: Codex review, then squash)**

```bash
git add pnpm-lock.yaml
git commit -m "依存関係: 本番依存の脆弱性をロックファイル更新で修正 (proxy-addr, body-parser, qs, grpc-js, fast-xml-parser, re2js)"
```

Tasks 3 and 4 go on the same branch. Push once after Task 4 and open one PR.

PR summary must include:
- **Libraries:** proxy-addr 2.0.7→2.0.8, body-parser 1.20.6→1.20.9, qs 6.15.3→6.16.2 (via express 4.22.2→4.22.3), @grpc/grpc-js 1.14.4→1.14.7 (functions), fast-xml-parser 5.11.1→5.12.1, re2js 2.8.6→2.10.0. Lockfile only.
- **Node.js (2026-11-11 security release, fixed 24.22.3):**
  - CI pinned `'24'` → `'24.22.3'` in `ci.yml` and `deploy.yml`.
  - `submitScore` logs `process.version` once at startup.
  - Production runs Google-managed `nodejs24` with automatic base updates and can't be pinned. Google hasn't published a 24.22.3 image yet (`public-image-current` is 24.22.1), so production is fixed only after that tag ships and the log shows `v24.22.3`.
  - Exposure is low (no https/http2/tls server in the function).
- **After merge:** `firebase deploy` skips unchanged functions, and Cloud Build re-resolves ranges instead of reading the lockfile. This PR changes `functions/src`, so its deploy should rebuild `submitScore` and pick up the patched libraries. Task 5 confirms that, and falls back to a forced functions deploy if the deploy log says it was skipped. Production Node moves to 24.22.3 only once Google ships the image (Task 6).

### Task 3: Pin Node 24.22.3 in CI (and locally)

**Files:**
- Modify: `.github/workflows/ci.yml:26` and `.github/workflows/deploy.yml:49`: `node-version: '24'` → `node-version: '24.22.3'`

- [ ] **Step 1: Make the edit**

Make both edits. `git grep -n "node-version" .github` should show only `'24.22.3'`. Leave `functions/package.json` `engines.node: "24"` as it is.

- [ ] **Step 2: Check the YAML**

Run: `pnpm lint` (Biome ignores YAML, so also eyeball the diff). Then run `git diff .github`.
Expected: two one-line changes.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/ci.yml .github/workflows/deploy.yml
git commit -m "CI: Node を 24.22.3 に固定 (2026-11-11 セキュリティリリース)"
```

- [ ] **Step 4: Update the local machine (outside the repo; tell the user, don't commit)**

Run: `volta install node@24.22.3 && node -v`
Expected: `v24.22.3`. Then re-run Task 2, Step 5 (full checks) under it.

- [ ] **Step 5: Confirm CI used 24.22.3 (on the PR)**

Run: `gh run view <ci-run-id> --log | grep -iE "Attempting to download 24.22.3|Found in cache @ .*24.22.3|node: v24.22.3|v24.22.3"`
Expected: a hit in the setup-node step, and the CI job green. If setup-node can't resolve 24.22.3, stop and report; don't fall back to `'24'`.

### Task 4: Log the Node version once at function startup (proof for production)

Nothing in the revision records the resolved base image, so this one line is the only direct proof of what Node the function runs. It also changes `functions/`, so this PR's deploy rebuilds the function instead of skipping it.

**Files:**
- Modify: `functions/src/index.ts` (module scope, right after `const db = getFirestore();`)

- [ ] **Step 1: Add the log line**

`import { logger } from 'firebase-functions';` then, at module scope: `logger.info('runtime', { node: process.version });`. This is a plain side effect and `index.ts` has no tests. The pure logic lives in `core.ts`, and the line has no logic to test, so there is no red/green step here. Match the file's comment style: one short comment saying why the line exists, naming the 2026-11 Node security release check.

- [ ] **Step 2: Check it locally**

Run: `pnpm --dir functions run build && pnpm lint && pnpm test`. Then run `npx firebase-tools@15.28.2 emulators:start --only functions,firestore` and look for the startup log line.
Expected: all green, and the emulator output shows `runtime {"node":"v24.22.3"}` (the local Node from Task 3, Step 4).

- [ ] **Step 3: Commit, push, open the PR**

```bash
git add functions/src/index.ts
git commit -m "functions: 起動時に Node のバージョンをログに出す"
```

Push `fix/dependency-security` and open the PR with the summary from Task 2, Step 7. The repo flow applies: Codex review, then squash.

### Task 5: Get the fix to production and confirm it (after merge)

**Files:** none.

- [ ] **Step 1: Confirm the CI deploy for Hosting**

Run: `gh run list --workflow=Deploy --limit 1` and `gh run view <id> --log | grep -E "hosting|Skipping the deploy of unchanged"`
Expected:
- The run succeeds and Hosting releases. In the live site, the JS asset hashes match the local `dist/assets` from the merged commit, and the site loads and works.
- Because Task 4 changed `functions/`, functions report "Successful update operation" for `submitScore(asia-northeast1)`. If they log "Skipping the deploy of unchanged functions" instead, do Step 2.

- [ ] **Step 2 (only if Step 1 skipped): Force a rebuild of the function (needs the user's gcloud/firebase login; ask before running)**

Run (from the merged `main`): `pnpm install --frozen-lockfile && FUNCTIONS_DEPLOY_UNCHANGED=true npx firebase-tools@15.28.2 deploy --only functions --project aoharu-34d5b0`
Expected: the output reports "Successful update operation" for `submitScore(asia-northeast1)`, not "Skipping".

- [ ] **Step 3: Confirm the new build**

Run: `gcloud functions describe submitScore --region asia-northeast1 --project aoharu-34d5b0 --format='value(updateTime,buildConfig.build)'`, then `gcloud builds log <build-id> --region asia-northeast1 --project aoharu-34d5b0 | grep -iE "npm (install|ci)|lock"`
Expected: `updateTime` is today. The build log shows `npm install` with no lockfile, so it resolved each range fresh at build time. Each target in the table is the newest version in its range as of today (`npm view <pkg>@"<range>" version`), so the patched versions are in the image.

- [ ] **Step 4: Smoke-test production**

Submit one score in the live game. The callable returns success, and `gcloud functions logs read submitScore --region asia-northeast1 --project aoharu-34d5b0 --limit 20` shows no errors and shows the `runtime` line. Expect `node: v24.22.1` today: production is not fixed yet, so report it that way.

### Task 6: Wait for Google's nodejs24 24.22.3 image and prove production picked it up

**Files:** none. This is a watch and verify task. It runs after Task 5 and repeats until it passes.

- [ ] **Step 1: Check for the 24.22.3 runtime tag (repeat, e.g. daily)**

Run:
```bash
gcloud artifacts docker tags list asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24 \
  --format='value(tag,version)' | grep -E "24_22_3|public-image-current|public-image-next"
```
Expected (pass): a `nodejs24_<date>_24_22_3_RC<nn>` tag exists **and** has the same digest as `public-image-current`. Until then, stop here and report "waiting on Google". A tag that only equals `public-image-next` does not count, because auto-update follows `current`.

- [ ] **Step 2: Let the function start on the new base**

Automatic base updates rebase at instance start. With no deploy, new instances pick up `public-image-current` as they start. To make it deterministic, create a new revision (this needs the user's login; ask first):
`FUNCTIONS_DEPLOY_UNCHANGED=true npx firebase-tools@15.28.2 deploy --only functions --project aoharu-34d5b0` (from up-to-date `main`). This is the same forced deploy as Task 5, Step 2, and it also re-resolves the library ranges.

- [ ] **Step 3: Confirm the service is still on managed auto-update and note the revision**

Run: `gcloud run services describe submitscore --region asia-northeast1 --project aoharu-34d5b0 --format='value(status.latestReadyRevisionName,metadata.annotations."run.googleapis.com/build-enable-automatic-updates",spec.template.metadata.annotations."run.googleapis.com/base-images")'`
Expected: a revision newer than `submitscore-00005-cop` (if Step 2 ran), `true`, and a base-images entry pointing at `.../serverless-runtimes/google-24-full/runtimes/nodejs24`.

- [ ] **Step 4: Prove the running version**

Call `submitScore` once (submit a score in the live game) so that a fresh instance starts. Then run:
`gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="submitscore" AND jsonPayload.message="runtime"' --project aoharu-34d5b0 --freshness=1d --limit 5 --format='value(timestamp,resource.labels.revision_name,jsonPayload.node)'`
Expected (production fixed): the newest entry, timestamped after Step 1 passed, shows `v24.22.3`. If it still shows `v24.22.1`, wait for instances to recycle, or redo Step 2, then check again.

- [ ] **Step 5: Report**

Report done only with the tag name and digest from Step 1, the revision from Step 3, and the log line from Step 4. Add a comment with them to the merged PR.

---

## Later (out of scope)

- **uuid 9.0.1 → 11.1.1** (moderate, GHSA-w5hq-g745-h8pq): needs a major bump (firebase-admin 13 → 14.5.1, which brings google-gax/gaxios with uuid ≥11), and the vulnerable `buf` argument isn't used.
- **@grpc/grpc-js 1.9.16 under root `firebase`**: every @firebase/firestore, including the latest, pins `~1.9.0`, so only an override can clear it. It is not in the browser bundle (Node build only), so it isn't worth the override.
- **A durable functions supply path**: today Cloud Build re-resolves ranges on every real build, and the lockfile doesn't control it. Options: deploy with a generated `functions/package-lock.json` (or `pnpm deploy` output), or add npm `overrides` floors to `functions/package.json`. Either one needs its own design.
- **Majors not taken**: express 5 / body-parser 2 (via firebase-functions 7), firebase 13. They aren't needed for these fixes.
- **Node beyond this release:** nothing pins production. If Google is ever slow on a Node security release, the only levers are waiting or leaving managed auto-update (deploying a container with a pinned base). That needs its own design, and the exposure is low today.
- **Dev tooling** (vite 5 → 6, vitest 2 → 4, esbuild, tinypool, source-map-js): out of scope because it is dev-only.
