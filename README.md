# aoharu

A web game, built with Phaser + Vite + TypeScript.

Live: https://aoharu-34d5b0.web.app

## Development

```sh
pnpm install
pnpm dev      # dev server
pnpm test     # vitest
pnpm build    # tsc --noEmit && vite build -> dist/
```

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which tests, builds,
and deploys `dist/` to Firebase Hosting. CI authenticates to GCP project
`aoharu-34d5b0` via Workload Identity Federation — no static credentials are
stored in GitHub.

## Leaderboard rollout (one-time)

Before the first functions deploy:

1. Firebase console → upgrade `aoharu-34d5b0` to the Blaze plan; set a
   Google Cloud budget alert (e.g. ¥100).
2. Firebase console → create the Firestore database, location
   `asia-northeast1`.
3. First functions deploy from an owner account (enables the required
   Google Cloud APIs interactively):
   `npx firebase-tools@15.28.2 deploy --only functions,firestore:rules --project aoharu-34d5b0`
4. Grant the CI deploy service account the extra roles functions need
   (fill in the two placeholders from the Google Cloud console):

   ```bash
   gcloud projects add-iam-policy-binding aoharu-34d5b0 \
     --member "serviceAccount:CI_SERVICE_ACCOUNT_EMAIL" --role roles/firebase.admin
   gcloud iam service-accounts add-iam-policy-binding \
     PROJECT_NUMBER-compute@developer.gserviceaccount.com \
     --member "serviceAccount:CI_SERVICE_ACCOUNT_EMAIL" --role roles/iam.serviceAccountUser
   ```
5. Artifact Registry (stores the function's container image) is free to
   500 MB; add a cleanup policy or occasionally delete old images in the
   console to stay at ¥0.

## Billing kill switch (one-time)

`stopBilling` detaches the billing account when spend passes the budget — a
budget on its own only sends mail. Until the steps below are done the function
deploys but never fires: nothing publishes to its topic, and it lacks
permission to act.

1. Enable the Cloud Billing API:

   ```bash
   gcloud services enable cloudbilling.googleapis.com --project aoharu-34d5b0
   ```
2. Create the topic the budget publishes to. The name must match
   `BUDGET_TOPIC` in `functions/src/index.ts`:

   ```bash
   gcloud pubsub topics create billing-alerts --project aoharu-34d5b0
   ```
3. Google Cloud console → Billing → Budgets & alerts → create a budget scoped
   to project `aoharu-34d5b0`, amount ¥100. Under "Manage notifications",
   tick **Connect a Pub/Sub topic** and select `billing-alerts` — without this
   the budget only emails and the kill switch never runs.
4. Let the function's runtime service account detach billing. Detaching needs
   `resourcemanager.projects.deleteBillingAssignment`, which lives in
   `roles/billing.projectManager` — a Resource Manager permission on the
   *project*, so the binding goes on the project, not the billing account:

   ```bash
   gcloud projects add-iam-policy-binding aoharu-34d5b0 \
     --member "serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
     --role roles/billing.projectManager
   ```

   Granting the same role on the billing account instead would leave the
   function without that permission, and `updateProjectBillingInfo` would fail
   with `PERMISSION_DENIED` at the one moment it is needed.

Budget data lags a few hours, so the switch caps a runaway at roughly the
budget rather than exactly ¥0 — `maxInstances: 1` on both functions is what
keeps that lag window cheap.

**After it fires** the project loses every paid service: the leaderboard stops
and this function cannot re-enable itself. Hosting keeps serving on the free
tier, so the game stays playable without ranking. Recover by reattaching the
billing account in the console.
