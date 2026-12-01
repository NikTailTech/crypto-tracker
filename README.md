# Crypto Tracker

[![CI](https://github.com/NikTailTech/crypto-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/NikTailTech/crypto-tracker/actions/workflows/ci.yml)
[![Release](https://github.com/NikTailTech/crypto-tracker/actions/workflows/release.yml/badge.svg)](https://github.com/NikTailTech/crypto-tracker/actions/workflows/release.yml)

Self-hosted portfolio tracker for crypto transactions: decimal-safe cost basis (FIFO / LIFO / average), Kraken CSV import, live prices, and tax export — backed by PostgreSQL and packaged for Docker / Kubernetes.

> **Not financial, tax, or legal advice.** Verify any report before filing or making decisions.

![Dashboard overview](docs/images/dashboard.png)

## Features

- **Cost basis:** FIFO, LIFO, and average cost with side-by-side strategy comparison
- **Kraken import:** spot trades and ledger CSV
- **Live prices:** Kraken public ticker for registered assets (BTC, ETH, ADA, USD)
- **Tax export:** yearly report as CSV or JSON
- Transaction CRUD, PnL / ROI, allocation & performance charts
- Backup export / import; light / dark / system theme

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js UI)"]
  App["Next.js app<br/>API + cost-basis engine"]
  DB[(PostgreSQL)]
  Kraken["Kraken public ticker"]

  Browser --> App
  App --> DB
  App --> Kraken
```

## Tech stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| Data | PostgreSQL 17, Prisma 8 (`@prisma/orm-postgres`) |
| Validation / math | Zod, decimal.js |
| Charts | Recharts |
| Tests | Vitest (unit + integration), Playwright (e2e) |
| Delivery | Docker (standalone image), GitHub Actions → GHCR, Kubernetes / k3s |

## Getting started

**Requirements:** Node.js 22.18+ (see `.nvmrc`), npm, Docker (recommended).

```bash
git clone https://github.com/NikTailTech/crypto-tracker.git
cd crypto-tracker
cp .env.example .env
docker compose up -d          # Postgres on host :5433 + app on :3000
npm install                   # for local `npm run dev` against the same DB
```

`.env` (from `.env.example`):

```env
DATABASE_URL="postgresql://crypto:crypto_dev_password@localhost:5433/crypto_tracker?schema=public"
DATABASE_URL_TEST="postgresql://crypto:crypto_dev_password@localhost:5433/crypto_tracker_test?schema=public"
```

- **Compose app image** already runs `prisma db migrate` on startup, then serves on [http://localhost:3000](http://localhost:3000).
- **Local Next.js:** apply migrations once, then develop:

```bash
npx prisma db migrate --db "$DATABASE_URL" --yes
npm run prisma:emit
npm run dev
```

There is no separate seed script; add transactions in the UI or via `POST /api/transactions`, or import a Kraken CSV / backup JSON.

## Testing

Three layers, each with a different job:

| Level | What it covers | Command |
| --- | --- | --- |
| **Unit** | Pure cost-basis / import / tax / schema logic; coverage gate on core modules | `npm run test:unit` or `npm run test:coverage` |
| **Integration** | API + storage against a real Postgres test DB (`DATABASE_URL_TEST`) | `npm run test:integration` |
| **End-to-end** | Browser flows (import, cost-basis switch, tax export, errors); Kraken HTTP mocked | `npm run test:e2e` |

Also: `npm run lint`, `npm run typecheck`, `npm run build`.

## CI/CD

On every pull request and push to `main`, [CI](.github/workflows/ci.yml) runs in parallel:

1. Lint & typecheck  
2. Unit tests (+ coverage artifact)  
3. Integration tests (Postgres service)  
4. Playwright e2e (Postgres + Chromium)  
5. Production `next build`  
6. Kubernetes manifest validation (`kubeconform` + `kustomize build`)

When CI succeeds on `main` (and on `v*.*.*` tags), [Release](.github/workflows/release.yml) builds with Docker Buildx and pushes to **GitHub Container Registry**:

`ghcr.io/niktailtech/crypto-tracker` — tags: commit SHA, `latest` (main), and semver for version tags.

## Deployment (Kubernetes / k3s)

Manifests are under [`k8s/`](k8s/) (Kustomize).

1. Copy and edit the Secret (gitignored):

   ```bash
   cp k8s/secret.example.yaml k8s/secret.yaml
   # set POSTGRES_PASSWORD / DATABASE_URL (in-cluster host: crypto-tracker-postgres)
   ```

2. Apply:

   ```bash
   export KUBECONFIG=/etc/rancher/k3s/k3s.yaml   # k3s example
   kubectl apply -k k8s/
   kubectl -n crypto-tracker rollout status statefulset/crypto-tracker-postgres
   kubectl -n crypto-tracker wait --for=condition=complete job/crypto-tracker-migrate --timeout=180s
   kubectl -n crypto-tracker rollout status deployment/crypto-tracker
   ```

3. Open via Ingress host `crypto-tracker.example.local`, or:

   ```bash
   kubectl -n crypto-tracker port-forward svc/crypto-tracker 3000:80
   ```

Prefer a **managed Postgres** in production; the bundled StatefulSet is for demos. App pods use `SKIP_DB_MIGRATE=1`; schema updates go through `migrate-job.yaml`.

## Design decisions

- **Cost-basis and tax logic are pure functions** under `src/lib/` so unit tests do not need Next.js or a database.
- **Integration tests hit real PostgreSQL** (not mocks) to catch Prisma / SQL and constraint bugs early.
- **E2E mocks the Kraken ticker** so UI flows stay deterministic and offline-friendly in CI.
- **Decimal.js everywhere for money** — avoid IEEE floats for amounts and fees.
- **Prisma 8 contract + migrations** keep schema and TypeScript types aligned; deploy uses `prisma db migrate`.
- **Multi-stage Docker + non-root + probes** match how the same image runs under Kubernetes.

## Project structure

```text
src/app/           # Pages + API routes
src/lib/engine/    # Cost basis + portfolio
src/lib/import/    # CSV / Kraken parsers
src/lib/reports/   # Tax report builders
prisma/            # Data contract
migrations/        # Schema migrations
k8s/               # Kustomize manifests
tests/e2e/         # Playwright
```

## Privacy

Local / self-hosted by design — no multi-user auth. Do not expose publicly without hardening. Keep `.env` and `k8s/secret.yaml` private.

## License

MIT — see [LICENSE](LICENSE). Contribution guide: [CONTRIBUTING.md](CONTRIBUTING.md).
