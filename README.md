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

Node 26.13.1 is pinned with Volta in `package.json`, and the workflows read
that pin. The deployed `submitScore` function runs on Cloud Functions
`nodejs24` (`engines` in `functions/package.json`) until `nodejs26` is GA, so
functions are typed against `@types/node` 24, and CI and the deploy also test
them on the Node major that `engines` names.

`pnpm test:emulator` exercises `submitScore` over HTTP against the Functions
and Firestore emulators. It only runs inside `emulators:exec`, as the
`functions-emulator` CI job does:

```sh
pnpm --dir functions run build
firebase emulators:exec --only functions,firestore --project demo-aoharu "pnpm test:emulator"
```

## Deployment

Pushing to `main` runs `.github/workflows/ci.yml`. When every CI job passes and
the push touches the app, it calls `.github/workflows/deploy.yml`, which tests,
builds, and deploys `dist/` to Firebase Hosting. CI authenticates to GCP project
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

## Cost controls

`submitScore` runs with `maxInstances: 1`. Without it the gen2 default of 100
lets an abusive caller autoscale the function to 100 containers, each billing
compute and a Firestore transaction — the widest cost exposure in the project,
for a game shared with a handful of friends.

For a hard cap, use a **spend cap budget** (Google Cloud console → Billing →
Budgets & alerts → Create budget → *Spend cap enforcement*). It is scoped to a
single project and a single service, so use `aoharu-34d5b0` + Cloud Run
functions. Spend caps pause the service rather than deleting anything, and
trigger on gross estimated cost, so they act faster than budget alerts.

Firestore and Firebase Hosting have no native spend cap. Their exposure is
bounded by usage instead: the leaderboard is one document read per session,
App Check would block scripted abuse if the URL ever spreads beyond friends,
and for `/survey.html`'s `suggestions` collection — the project's first
unauthenticated write endpoint — App Check enforcement is what bounds write
volume, since the create-only rule bounds shape but not rate.

A `stopBilling` function that detached the billing account once lived here as a
backstop for those two services. It was removed in favour of the native spend
cap: deploying a Pub/Sub-triggered function needs Eventarc and Pub/Sub roles the
CI service account does not have, so it broke every deploy while being inert
anyway. Recover it from `git show 43f2576` if it is ever wanted — it also needs
a project-scoped budget publishing to a topic, and `roles/billing.projectManager`
granted on the *project* (not the billing account).

Survey submissions from `/survey.html` land in the Firestore `suggestions`
collection, one document per idea (`text`, `stage`, `tier`, `name`,
`createdAt`). The rules allow `create` alone — no client can read, edit or
delete them — so the Firebase console is the only place to read them, and
deleting junk is a console job too.

## Credits

- Icons by [game-icons.net](https://game-icons.net) (Lorc, Delapouite, sbed) — [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- Dice and medal icons from [Kenney's Board Game Icons](https://kenney.nl/assets/board-game-icons) — CC0
