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
