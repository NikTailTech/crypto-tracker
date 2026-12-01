# Crypto Tracker

Self-hosted Next.js app to track crypto transactions, calculate cost basis, and monitor portfolio performance with high-precision decimal math.

Built for personal portfolio management, tax-prep workflows, and strategy comparison (FIFO, LIFO, Average Cost).

> **Not financial, tax, or legal advice.** Reports can support your own workflows; verify outputs before filing or making decisions.

## Features

- PostgreSQL persistence (Prisma 8)
- Decimal-safe financial math (`decimal.js`)
- Transaction types: buy, sell, swap, transfer, staking reward, airdrop, fee-only
- Cost basis engine: FIFO, LIFO, Average Cost
- Realized / unrealized PnL, ROI, fees, and side-by-side strategy comparison
- Dashboard charts (allocation + performance)
- Transaction CRUD
- CSV import, including Kraken spot trades and ledger exports
- Live price refresh from Kraken public ticker (for registered assets only)
- Tax report by year + CSV/JSON export
- Backup export / import
- Theme: light, dark, system
- Customizable platform accent color

## Requirements

- Node.js **22.18+**
- npm
- Docker (recommended) **or** another PostgreSQL **17** instance

## Quick start

### 1. Clone and install

```bash
git clone https://github.com/NikTailTech/crypto-tracker.git
cd crypto-tracker
npm install
```

### 2. Database

Start local PostgreSQL (credentials match `.env.example`):

```bash
docker compose up -d
cp .env.example .env
```

`.env` must contain `DATABASE_URL`, for example:

```env
DATABASE_URL="postgresql://crypto:crypto_dev_password@localhost:5432/crypto_tracker?schema=public"
```

Apply the schema (first run):

```bash
npx prisma db migrate
```

If you prefer initializing an empty contract against a fresh database:

```bash
npx prisma db init
```

### 3. Run the app

```bash
npm run prisma:emit
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you are redirected to `/dashboard`.

### Useful commands

```bash
npm run dev          # Local development server
npm run build        # Production build
npm run start        # Run production build
npm run lint         # ESLint
npm test             # Vitest suite
npm run prisma:emit  # Regenerate contract.json / contract.d.ts
```

## Deploy to Kubernetes (k3s)

Manifests live under `k8s/` and are applied with Kustomize (`kubectl apply -k k8s/`).

1. **Copy and edit the Secret** (gitignored; never commit real credentials):

   ```bash
   cp k8s/secret.example.yaml k8s/secret.yaml
   # set POSTGRES_PASSWORD / DATABASE_URL — for the in-cluster DB, keep the
   # host as crypto-tracker-postgres
   ```

2. **Point at your cluster** (k3s example):

   ```bash
   export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
   ```

3. **Apply manifests** (namespace, ConfigMap, Secret, Postgres StatefulSet, migrate Job, app Deployment/Service/Ingress):

   ```bash
   kubectl apply -k k8s/
   ```

4. **Wait for Postgres, then ensure migrations finished** (re-run the Job if you apply again later):

   ```bash
   kubectl -n crypto-tracker rollout status statefulset/crypto-tracker-postgres
   kubectl -n crypto-tracker wait --for=condition=complete job/crypto-tracker-migrate --timeout=180s
   kubectl -n crypto-tracker rollout status deployment/crypto-tracker
   ```

5. **Reach the app** via the Ingress host `crypto-tracker.example.local` (add it to `/etc/hosts` pointing at your node, or change the host in `k8s/ingress.yaml`). Or port-forward:

   ```bash
   kubectl -n crypto-tracker port-forward svc/crypto-tracker 3000:80
   curl -sS http://127.0.0.1:3000/api/health
   ```

Notes:

- The bundled Postgres StatefulSet is for demos / single-node k3s. Prefer a **managed PostgreSQL** for production and point `DATABASE_URL` at it (you can drop `postgres.yaml` from `kustomization.yaml`).
- App pods set `SKIP_DB_MIGRATE=1`; schema changes go through `migrate-job.yaml` (`prisma db migrate`).
- Image: `ghcr.io/niktailtech/crypto-tracker:latest` (published by the Release workflow).

## Privacy and security

- Designed for **local / self-hosted** use. There is no multi-user auth layer.
- All portfolio data lives in **your** PostgreSQL instance.
- Do not expose the app to the public internet without adding authentication and hardening.
- Keep `.env` private. Only `.env.example` is committed.
- Kraken price refresh uses the **public** ticker API (no API key). CSV import stays on your machine.

## How it works

### Data storage

Application data lives in PostgreSQL. Prisma 8 reads `prisma/contract.prisma`; the runtime client is in `src/lib/db.ts`. API routes access data through `src/lib/storage.ts`.

Tables: `transactions`, `settings`, `prices`, `exchange_rates`.

JSON backup export/import (`/api/backup`, `/api/import`) is an interchange format only — PostgreSQL is the source of truth.

### Processing flow

```text
UI page → API route → Zod validation → Prisma / PostgreSQL + engine → response → UI
```

The engine:

- Orders transactions chronologically
- Builds and consumes lots by strategy (FIFO / LIFO / Average Cost)
- Includes fees in cost basis
- Tracks realized events and open holdings
- Produces dashboard summary, allocation, and performance data

### Pricing and FX

Portfolio valuation price source order:

1. `GET /api/portfolio?prices=BTC:...,ETH:...` query override
2. Prices stored in PostgreSQL
3. Last known transaction price per asset

### Prices and Kraken refresh

On **Prices**, add the tokens you track, then optionally use **Refresh from Kraken**.

- Refresh updates only assets **already registered** in Prices.
- Supported live symbols today: `BTC`, `ETH`, `ADA`, `USD`.
- If Prices is empty, the app asks you to add at least one token first (it will not invent a default set of coins).
- Quotes are stored in CHF, EUR, and USD. Portfolio valuation prefers CHF.

### Kraken CSV import

On **Transactions**, you can import:

- Kraken **spot trades** CSV
- Kraken **ledger** CSV (used as source of truth for deposits, Earn rewards, and related legs)

Unsupported CSV layouts are rejected with a clear error.

## Pages

| Route | Purpose |
| --- | --- |
| `/dashboard` | Overview, allocation, performance, strategy comparison |
| `/transactions` | List, filter, sort, CRUD, CSV import |
| `/assets/[symbol]` | Single-asset detail and history |
| `/prices` | Manual quotes + Kraken refresh |
| `/reports` | Tax report by year + export |
| `/settings` | App config, FX rates, backup / restore |

## API overview

| Method | Path | Description |
| --- | --- | --- |
| `GET` / `PUT` | `/api/prices` | Read / replace price map |
| `POST` | `/api/prices/refresh` | Refresh registered Kraken-supported prices |
| `GET` / `POST` / `PUT` | `/api/transactions` | List / create / update |
| `GET` / `PATCH` / `DELETE` | `/api/transactions/[id]` | Single transaction |
| `GET` / `PUT` | `/api/settings` | App settings |
| `GET` / `PUT` | `/api/exchange-rates` | FX rates |
| `GET` | `/api/portfolio` | Summary, allocation, performance |
| `GET` | `/api/backup` | Export backup JSON |
| `POST` | `/api/import` | Import backup JSON |
| `POST` | `/api/import/csv` | Import transactions CSV |
| `GET` | `/api/reports/tax?year=YYYY` | Tax report |
| `GET` | `/api/reports/export?year=YYYY&format=csv\|json` | Export report file |

## Example transaction

```json
{
  "id": "tx-001",
  "date": "2024-01-15T10:30:00.000Z",
  "type": "buy",
  "asset": "BTC",
  "amount": "0.5",
  "price_per_unit": "42000",
  "total_value": "21000",
  "fee": "21",
  "fee_asset": "CHF",
  "wallet": "Exchange",
  "exchange": "Coinbase",
  "notes": "Initial purchase"
}
```

### Fee paid in another asset

If the fee is paid in crypto (for example `BNB`), set:

- `fee_asset` — e.g. `BNB`
- `fee_price_per_unit` — price of 1 fee asset at trade time, in the transaction currency

This keeps fee accounting and cost basis accurate.

## Project structure

```text
src/
  app/               # Next.js App Router pages + API routes
  components/        # UI / layout / forms
  lib/
    db.ts            # Prisma Postgres client
    storage.ts       # Data access
    engine/          # Cost basis + portfolio
    import/          # CSV / Kraken parsers
    krakenPrices.ts  # Public Kraken ticker client
    schemas.ts       # Zod validation
    fx.ts            # Currency helpers
  types/             # Shared TypeScript types
prisma/
  contract.prisma    # Prisma 8 data contract
migrations/          # Schema migrations
docker-compose.yml   # Local PostgreSQL 17
```

## Tech stack

- Next.js 16 (App Router)
- React 19 + TypeScript
- PostgreSQL 17
- Prisma 8
- Tailwind CSS 4
- Zod
- decimal.js
- Recharts
- Vitest

## Contributing

Issues and pull requests are welcome. For larger changes, open an issue first so we can align on scope.

Before opening a PR:

```bash
npm run lint
npm test
npm run build
```

## License

MIT — see [LICENSE](LICENSE).
