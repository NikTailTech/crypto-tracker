# Contributing

Thanks for improving Crypto Tracker. Issues and pull requests are welcome; for larger changes, open an issue first so we can agree on scope.

## Prerequisites

- Node.js from [`.nvmrc`](.nvmrc) (22.x)
- Docker (for Postgres via `docker compose`)
- Copy env: `cp .env.example .env`

## Before opening a pull request

Run these from the repo root (with Postgres up and `.env` set):

```bash
npm run lint
npm run typecheck
npm run format:check
npm run test:unit
npm run test:coverage
npm run test:integration
npm run test:e2e
npm run build
```

Shorter smoke check when you only touched pure logic:

```bash
npm run lint && npm run typecheck && npm run test:unit && npm run build
```

CI also validates Kubernetes manifests (`k8s/`). If you change YAML under `k8s/`, ensure `kustomize build` / kubeconform would still pass (see the **Kubernetes validate** job in `.github/workflows/ci.yml`).

## Conventions

- Prefer small, focused PRs aligned with one concern.
- Keep financial math on `decimal.js` string/Decimal paths — no raw `number` arithmetic for money.
- Do not commit `.env`, `k8s/secret.yaml`, or generated skill folders under `.cursor/skills/` / `.agents/skills/`.
- Match existing TypeScript, ESLint, and Prettier settings (`npm run format`).

## License

By contributing, you agree that your contributions are licensed under the MIT License ([LICENSE](LICENSE)).
