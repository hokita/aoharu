# Audit Checks (aoharu) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** aoharu gets a PR gate for production high+ advisories, a nightly audit on `main` (dev deps, deployed function image, deployed Node runtime, Actions pins), and Dependabot. Today's high and critical findings are fixed first.

**Architecture:** There are three PRs, run in the spec's §9 order. The two fix PRs are a pnpm override for grpc-js and a dev toolchain bump. Then a gates PR adds CI jobs, `audit-nightly.yml`, `dependabot.yml`, SHA pins and two small TS scripts (Actions-pin check, runtime judge) built with TDD. The scripts run directly on Node 24.22.3, which strips types natively.

**Tech Stack:** pnpm 11.18.0 workspace (root web + `functions`, lockfile v9), Vite, Vitest, Biome, GitHub Actions, Trivy (Docker image), gcloud (WIF auth like `deploy.yml`).

**Spec:** `docs/superpowers/specs/2026-11-22-audit-checks-design.md` in the orchestrator's repo (aoharu parts only), with the aoharu section of its 2026-11-22 survey.

## Verified state (2026-11-22, branch from `3e1819a`)

| Check | Result |
|---|---|
| `pnpm audit --prod` | high: `@grpc/grpc-js@1.9.16` GHSA-m9gg-hp2v-232j (via firebase 12.18.0 → @firebase/firestore 4.17.1 `~1.9.0`); low GHSA-f596-whhp-79r4 (same pkg); moderate uuid 9.0.1 (functions › firebase-admin 13, out of scope) |
| `pnpm audit` (all) | crit: vitest 2.1.9 GHSA-5xrq-8626-4rwp, tinypool 1.1.1 GHSA-5gmw-xhrv-c9v3 + GHSA-85c8-ppgw-ccpr. high: vite 5.4.21 GHSA-587h-7wmj-h5pm, source-map-js 1.2.1 GHSA-68fv-2mgg-jv7q, grpc-js |
| vitest 3.2.7 | still depends on tinypool `^1.1.1` (no fix there), so the target is **vitest 4.1.12** (no tinypool, and it also clears both @vitest moderates) |
| Trial in this worktree (reverted) | override + `vitest@^4.1.12` `vite@^6.4.6` + `pnpm update source-map-js` (→1.2.4) gives `pnpm audit --audit-level high` exit 0, and only the uuid moderate is left. `pnpm why @grpc/grpc-js` shows only 1.14.7. Lint ok, 1442/1442 tests pass, build ok, functions tsc ok. **But** `tsc` fails with `Cannot find module 'node:path'` until `@types/node` is declared: it used to arrive only through vite 5's peer resolution |
| grpc-js in browser bundle | `dist/assets/firebase-*.js` has only `grpcFlowControlWindow` option names, 0 hits for `@grpc/grpc-js`. `src/firebase.ts` is the only Firestore importer; every test that touches it mocks `../firebase`. **No test loads Firestore's Node entry.** |
| Production runtime | log `runtime {node}` (from #82): `v24.22.1` on `submitscore-00007-rax` (2026-11-21). Google tags: newest `nodejs24_20261118_24_22_1_RC00`, no `24_22_3`. So the runtime check would **warn** today |
| Function image | `gcloud run revisions describe` → `status.imageDigest` = `asia-northeast1-docker.pkg.dev/<project>/gcf-artifacts/…submit_score@sha256:…`, readable with `gcloud artifacts docker images describe` (user creds) |
| Deploy SA | had no logging role, so it couldn't read the runtime log. `roles/logging.viewer` was granted 2026-11-22 (user approved) |
| Trivy | `aquasec/trivy:0.76.2` (2026-11-05), index digest `sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb`, identical on ghcr.io |
| GitHub | private; Dependabot alerts off (404); no open PRs; rulesets impossible (free plan); secret scanning unavailable |
| e2e | aoharu has **no e2e suite**. The substitute is a production smoke after each deploy (below) |

## Global Constraints

- No code comments, no lint/type/audit ignores. The only allowed exception is a user-approved, expiring entry. None is needed today, so `.github/audit-exceptions.yml` is **not** built.
- Never silence a gate: no `|| true`, `continue-on-error`, `--ignore-unfixed`, or lowered `--audit-level`.
- Every `uses:` is a full 40-char lowercase commit SHA (or `./…`, or `docker://…@sha256:<64 hex>`), checked by `.github/scripts/check_action_pins.py` (see Task 1.1). The no-comments rule still forbids a trailing `# vX`, but that's enforced in review: the parser-based checker reads the YAML value, so a comment after a valid SHA is invisible to it. Trivy runs as `aquasec/trivy:0.76.2@sha256:8f6bb947…768fb` via `docker run`, never trivy-action.
- No new secrets. Nightly auth = `deploy.yml`'s `google-github-actions/auth` with `WIF_PROVIDER` / `WIF_SERVICE_ACCOUNT`, `permissions: contents: read, id-token: write`.
- Merging to `main` deploys (`deploy.yml` paths include `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.github/workflows/deploy.yml`). Watch every deploy, then smoke production.
- Workers never merge or comment on GitHub. Nothing is installed outside the worktree.

**Verification bundle** (runs on every PR, pasted into the PR description):
`pnpm install --frozen-lockfile && pnpm lint && pnpm test && pnpm run build && pnpm --dir functions run build`, all exit 0.
**Production smoke** (after each deploy): the deploy run is green. Then open the Hosting URL: the menu leaderboard loads (Firestore read), and `survey.html` loads. The function deploy is expected to log "Skipping … unchanged functions".

## Review Focus

1. Runtime judge when production is **ahead of or equal to** the newest Google tag and no newer security release exists: it must be `ok`, not `warn`.
2. Runtime judge when the Google tag is newer than the security target but production is still behind: it must be `fail` (not just an exact `24_22_3` match).
3. Runtime log missing (no instance started in the freshness window): the job must fail with a clear message, not pass on an empty version.
4. Pin checker on `uses: ./local-action`, `docker://…@sha256:…`, quoted values, and `uses:` inside `steps` vs at job level (reusable workflow).
5. The access token for Trivy's registry pull must never be printed (mask it, and pass it by env, not argv).

---

## Step 0 — orchestrator, before any PR (settings)

- [x] `gh api -X PUT repos/hokita/aoharu/vulnerability-alerts` → 204. Read back with `gh api repos/hokita/aoharu/vulnerability-alerts -i`, which should give 204.
- [x] Confirm Dependabot reads pnpm 11's v9 lockfile: within ~1 h, `gh api repos/hokita/aoharu/dependabot/alerts --jq '.[].security_advisory.ghsa_id'` lists GHSA-m9gg-hp2v-232j and GHSA-5xrq-8626-4rwp. If it doesn't, report it before step 1 (the `npm` ecosystem entry would be useless).
- [x] Do **not** enable security updates yet.

## PR 1 (draft first) — `chore/audit-checks`: gates

Opened as a draft right after step 0 (§9 step 1). It is finished and made ready only after PR 2 and PR 3 merge.

### Task 1.1: Actions pin checker (TDD)

> **Replaced on 2026-11-22 (Task 1.1d).** A line-based checker can't be made fail-closed: an adversarial review found 15 valid-YAML `uses` forms that passed it, such as anchors or tags on the key, explicit `?` keys, multi-line flow collections and CR/NEL/LS line breaks. On the orchestrator's instruction, aoharu now carries eagle's parser-based checker, copied byte-identical from hokita/eagle 837d219 (PR #46): `.github/scripts/check_action_pins.py`, its tests and fixtures, and `requirements-pins.txt` (PyYAML 6.0.3, hash-pinned; all 73 hashes checked against PyPI). It walks every key that parses to `uses` across all documents, and adds a text pass for commented-out `uses`. Exit 0 means clean, 1 offenders, 2 unusable input. Only the CI wiring is adapted: the `Action pins` job in `ci.yml` and `audit-nightly.yml` runs eagle's three steps, and the checker scans the directory (`.yml` and `.yaml`). The TS files below were removed; the steps record what was built first.

**Files:** Create `scripts/audit/actionPins.ts`, `scripts/audit/action-pins.ts` (CLI), `scripts/audit/__tests__/actionPins.test.ts`. Modify `tsconfig.json`: add `"scripts"` to `include` and set `"allowImportingTsExtensions": true` (noEmit is already on).

**Interfaces:** Produces `findUnpinnedUses(yaml: string): { line: number; ref: string }[]`. The CLI takes a list of workflow files, prints `file:line ref` per offender, and exits 1 if there are any.

- [x] Tests (red): `actions/checkout@v4` gives `[{line, ref:'actions/checkout@v4'}]`. A `@<40 hex>` ref gives `[]`. A 39-hex or `@main` ref is flagged. `./local` and `docker://x@sha256:<64 hex>` give `[]`, and `docker://x:1` is flagged. `'quoted@v1'` is flagged. A job-level `uses: o/r/.github/workflows/w.yml@v1` is flagged.
- [x] `pnpm vitest run scripts/audit` fails, then implement (line-based regex on `uses:`, with no YAML dependency), then it passes.
- [x] `node scripts/audit/action-pins.ts .github/workflows/*.yml` against today's workflows gives exit 1, listing 3 + 4 refs (the plan first said 4 + 5, a miscount). Commit.

### Task 1.2: Runtime judge (TDD)

**Files:** Create `scripts/audit/runtime.ts`, `scripts/audit/runtime-check.ts` (CLI), `scripts/audit/__tests__/runtime.test.ts`.

**Interfaces:** Produces `judgeRuntime(input: { production: string; releases: { version: string; security: boolean }[]; googleTags: string[] }): { status: 'ok' | 'warn' | 'fail'; message: string }`. `production` is e.g. `v24.22.1`, `releases` is `https://nodejs.org/dist/index.json`, and tags look like `nodejs24_20261118_24_22_1_RC00`. CLI: `node scripts/audit/runtime-check.ts <production> <index.json> <tags.txt>` writes the message to `$GITHUB_STEP_SUMMARY`, prints `::warning::` on warn, and exits 1 only on fail.

Rule (clarified by the user on 2026-11-22): `newer` = every `security: true` release in production's major newer than production; none gives `ok`. Let `newestTag` be Google's highest-version tag of that major. If any `newer` release is ≤ `newestTag`, the result is `fail` ("Google has published nodejs24 <newestTag> with Node ≥<highest such release>; production runs <production>. Force a functions rebuild (`npx firebase-tools@15.28.2 deploy --only functions:submitScore`; a plain deploy skips the unchanged function) or confirm the automatic base-image update."). Otherwise it is `warn` ("Google hasn't published a nodejs24 image with Node <lowest `newer` release> yet; production runs <production>."). Broken input never passes. It throws, so the CLI exits 2, when no tag of production's major parses, or when production's version is missing from `index.json` (added after the final review).

- [x] Tests (red), using today's data: `v24.22.1` + 24.22.3 security + newest tag `…_24_22_1_…` gives warn. Add tag `…_24_22_3_RC00` and it gives fail. Tag `…_24_22_4_…` (newer than target) gives fail. Production `v24.22.3` gives ok. Production ahead of every tag gives ok. Non-security newer release only gives ok. Other-major releases are ignored. An empty `production` throws. Tags `public-image-current`/`latest` are ignored.
- [x] Red, then implement, then green. Commit.

### Task 1.3: Workflows, Dependabot, SHA pins

**Files:** Modify `.github/workflows/ci.yml` and `deploy.yml`. Create `.github/workflows/audit-nightly.yml` and `.github/dependabot.yml`.

- [x] Pin every `uses:` in both existing workflows to the SHA of its current major tag (`gh api repos/<o>/<r>/commits/<tag> --jq .sha`). `google-github-actions/auth` is already v3.
- [x] `ci.yml`: add jobs `audit-prod` (setup as in `check`, then `pnpm audit --prod --audit-level high`; this needs no install) and `action-pins` (setup-node, then `node scripts/audit/action-pins.ts .github/workflows/*.yml`).
- [x] `audit-nightly.yml`: `on: schedule: cron '20 18 * * *'` + `workflow_dispatch`, with separate jobs `audit-prod`, `audit-dev` (`pnpm audit --audit-level high`), `action-pins`, `deployed-image` and `runtime`. The last two auth as in `deploy.yml`.
  - `deployed-image`: revision = `gcloud run services describe submitscore --region asia-northeast1 --format='value(status.latestReadyRevisionName)'`, then image = `gcloud run revisions describe … --format='value(status.imageDigest)'`. Then `docker run --rm -e TRIVY_USERNAME=oauth2accesstoken -e TRIVY_PASSWORD aquasec/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"`, with the token from `gcloud auth print-access-token` behind `::add-mask::`.
  - `runtime`: production = newest `jsonPayload.node` from `gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="submitscore" AND jsonPayload.message="runtime"' --limit 1 --freshness 30d`, failing if it's empty. Tags = `gcloud artifacts docker tags list asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24`. Index = `curl -fsS https://nodejs.org/dist/index.json`. Then the CLI from Task 1.2.
  - The project ID and region are reused from `deploy.yml`; there are no new identifiers.
- [x] `dependabot.yml`: `npm` at `directories: ["/"]` with `open-pull-requests-limit: 0`, and `github-actions` at `"/"`, `weekly`, in one group `actions: patterns: ["*"]`. There's no docker entry (aoharu has no Dockerfile).
- [x] Local checks: the verification bundle passes, `node scripts/audit/action-pins.ts .github/workflows/*.yml` exits 0, and `pnpm audit --prod --audit-level high` stays red until PR 2 is merged and rebased in.

### Task 1.4: First real scan on the draft (§9 step 1)

- [x] Prerequisite (orchestrator, spec §7): `roles/logging.viewer` granted to the deploy SA (the user approved it 2026-11-22).
- [x] A temporary commit added `pull_request:` to `audit-nightly.yml` (run 45018937425, and 45019397356 after rebasing on #86). Results:
  - `Action pins`, `Audit prod deps` and `Audit dev deps` (after #86): green.
  - `Deployed Node runtime`: the first try was `PERMISSION_DENIED` on the logs, because the IAM grant hadn't spread yet. The rerun was green with the warning "Google hasn't published a nodejs24 image with Node v24.22.3 yet; production runs v24.22.1."
  - `Deployed function image`: **failed before scanning**, with `docker pull` returning "not found". Cause: the Firebase-managed policy `firebase-functions-cleanup` on `gcf-artifacts` (DELETE `olderThan: 86400s`). The deployed digest `d0051621…` is gone, and the registry returns `MANIFEST_UNKNOWN`. Because Firebase skips unchanged functions, the deployed image normally doesn't exist on the night of a scan. That broke the spec's premise. **User decision (option A):** the orchestrator added a second policy `keep-latest-2` (KEEP, `mostRecentVersions.keepCount: 2`). In Artifact Registry, KEEP overrides DELETE.
- [x] The image job now fails loudly (`::error::`, exit 1), never green or skipped, in two cases. It fails when `keep-latest-2` is missing from `gcf-artifacts`. It also fails when the deployed digest isn't in the registry, and that message names the forced-rebuild fix. With the keep policy in place, a missing image means drift. A warning would hide that indefinitely.

### Task 1.4b: Restore a scannable image, prove the keep policy survives a deploy

- [x] Orchestrator, with the user's OK (a production deploy): from up-to-date `main`, run `pnpm install --frozen-lockfile && npx firebase-tools@15.28.2 deploy --only functions:submitScore --project <project>`. The output should say "Successful update operation" for `submitScore(asia-northeast1)`, not "Skipping". **`FUNCTIONS_DEPLOY_UNCHANGED=true` does not work** in firebase-tools 15.28.2: `lib/deploy/functions/release/planner.js` skips an unchanged function unless it is targeted with `--only functions:<name>` (`targetedByOnly`), and the variable only appears in a help message. The first try on 2026-11-22 with the variable printed `Skipped (No changes detected)`.
- [x] Read-only checks after that deploy:
  - `gcloud artifacts repositories describe gcf-artifacts --location asia-northeast1 --format=json | jq '.cleanupPolicies | keys'` still lists `firebase-functions-cleanup` and `keep-latest-2`, so firebase deploy left the KEEP policy alone. If it didn't, stop and tell the user.
  - The new revision's `status.imageDigest` resolves with `gcloud artifacts docker images describe`.
  - The `runtime` log on the new revision gives its Node version.
- [x] Re-run the nightly jobs on the draft. `Deployed function image` is either green, or red only on real Trivy findings. A high+ with a fixed version gets a fix. One with no fixed version goes to the user, and no exception is added.
- [x] Revert the temporary `pull_request:` commit.

### Task 1.5: Red once, then green, then ready (§9 step 3)

- [x] After PR 2 (#85) and PR 3 (#86) merge: rebase. All PR jobs are green and `pnpm audit --audit-level high` exits 0 locally.
- [x] Task 1.4b is done: the image job is green on a fresh image, and the temporary trigger is reverted.
- [x] Red demo: branch `chore/audit-red-demo` off this branch adds prod dep `lodash@4.17.20` (GHSA-35jh-r3h4-6jhm, high) and changes one `uses:` back to `actions/checkout@v4`. Open a draft PR. `audit-prod` and `action-pins` fail. Link the run in PR 1's description, then close that PR and delete the branch.
- [ ] Mark PR 1 ready. Codex review, then merge (orchestrator). The merge triggers `deploy.yml` (SHA pins), so watch the deploy and run the smoke.
- [ ] `gh workflow run audit-nightly.yml --ref main`: all jobs green, including `Deployed function image`; `runtime` green with a warning in its summary.
- [ ] On every later functions deploy (any PR touching `functions/`): re-check that `keep-latest-2` is still on `gcf-artifacts`. The nightly's policy guard also catches it.

## Follow-ups (not in this rollout)

- The Trivy pin `aquasec/trivy:0.76.2@sha256:…` lives in a `docker run` line. Neither Dependabot ecosystem bumps it, so it needs a manual bump: a release after 0.76.2, checked against GHSA-69fq-xp46-6x23, at its new digest. A stale scanner still downloads a fresh DB, and a DB schema change fails red, not green.
- `actions/checkout@v4` and `actions/setup-node@v4` target the deprecated Node 20. Dependabot's weekly github-actions PR will propose the new majors.

## PR 2 — `fix/grpc-js-override`: production high (§9 step 2)

- [x] Red: on fresh main, `pnpm audit --prod --audit-level high` exits 1 (grpc-js).
- [x] Add `overrides: { '@grpc/grpc-js@<1.13.6': 1.14.7 }` to `pnpm-workspace.yaml`, then `pnpm install`.
- [x] Green: `pnpm audit --prod --audit-level high` exits 0, and `pnpm why @grpc/grpc-js` shows only 1.14.7.
- [x] Verification bundle. `grep -c '@grpc/grpc-js' dist/assets/*.js` gives 0. The PR description says plainly that **no test loads Firestore's Node entry** (every test mocks `../firebase`), so the suites prove the override harmless only for the browser bundle.
- [x] Codex review, then merge, then watch the deploy (Hosting redeploys, functions skipped), then smoke.
- [x] If anything breaks: stop and bring the user an expiring-exception proposal. Never add one yourself. Nothing broke.

## PR 3 — `fix/dev-toolchain`: dev high/critical (§9 step 2b, decision 2)

- [x] Red: `pnpm audit --audit-level high` exits 1 (vitest, tinypool, vite, source-map-js).
- [x] `pnpm add -D vitest@^4.1.12 vite@^6.4.6 @types/node@^24` (declares the Node types the tests import; `tsc` breaks without them), then `pnpm update source-map-js`.
- [x] Green: `pnpm audit --audit-level high` exits 0, and `pnpm audit --prod --audit-level high` exits 0.
- [x] Verification bundle (the trial gave 1442/1442). `pnpm dev`, then the game loads on localhost (vite 6 dev server).
- [x] Codex review, then merge, then watch the deploy, then smoke.

## Step 4 — orchestrator, after PR 1 merges

- [ ] `gh api -X PUT repos/hokita/aoharu/automated-security-fixes` → 204. Read back with `gh api repos/hokita/aoharu/automated-security-fixes --jq .enabled`, which should give `true`.
- [ ] Not possible on aoharu: rulesets/required checks (free private, 403) and secret scanning. The block is the orchestrator's rule: never merge a PR with a red check.

## Step 5 — waits on Google

- [ ] Once a `nodejs24_*_24_22_3_*` (or newer) tag exists, the nightly `runtime` job fails. Then force a functions rebuild from `main` (`npx firebase-tools@15.28.2 deploy --only functions:submitScore`; `gh workflow run deploy.yml` alone skips the unchanged function), or wait for the automatic base update. Done when the `runtime` log shows `v24.22.3` and the nightly is green.
