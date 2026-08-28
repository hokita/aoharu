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
