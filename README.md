# Expense Planner

Mobile-first personal finance planning app (Thai UI, THB, Asia/Bangkok).

**Status:** Phase 0 — Scaffold only. No features yet.

## Stack

| App | Tech |
| --- | --- |
| `apps/web` | Next.js (App Router, TS), HeroUI, Tailwind |
| `apps/api` | NestJS (TS), Mongoose, class-validator, Swagger |
| `packages/shared` | shared types, zod schemas, finance calc, Thai bank seed |
| DB | MongoDB |
| Tooling | pnpm workspaces + Turborepo + Docker Compose |

## Requirements

- Node >= 20, pnpm (via corepack: `corepack enable`)
- Docker + Docker Compose (for the containerized dev flow)

## Quick start (Docker, recommended)

```bash
cp .env.example .env
docker compose up --build
```

- Web: http://localhost:3000
- API health: http://localhost:3001/health
- Mongo: mongodb://localhost:27017

พอร์ตทั้งหมดกำหนดที่ `.env` (`WEB_PORT` / `API_PORT` / `MONGO_PORT`) เป็นแหล่งเดียว และถูกใช้ทั้ง `docker compose` และ `pnpm dev` บน host

The home page calls the API `/health` endpoint and shows the result.

## Quick start (local, without Docker)

Needs a running MongoDB on `localhost:27017` (e.g. `docker compose up mongo`).

```bash
corepack enable
pnpm install
pnpm --filter @expense-planner/shared build   # build shared once
pnpm dev                                       # turbo: runs web + api
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run all apps in dev (hot reload) |
| `pnpm build` | Build all packages/apps |
| `pnpm typecheck` | Type-check all packages/apps |
| `pnpm clean` | Clean build artifacts |

## Layout

```
apps/web          Next.js app (App Router)
apps/api          NestJS API (Mongoose)
packages/shared   shared types / zod schemas / finance calc / bank seed list
Dockerfile.dev    dev-only image used by docker-compose
docker-compose.yml
AGENTS.md         Ponytail working agreement
```

## Roadmap

- Phase 0 — Scaffold (current)
- Phase 1 — Auth (email + password) + user-scoped guards
- Phase 2 — Banks seed + payment methods + transactions + categories + Home
- Phase 3 — Subscriptions + Calendar
- Phase 4 — Loans / credit card installments / statements + calculator + tests
- Phase 4b — Investment plans, contributions, manual valuation
- Phase 5 — Social login + fly.io deploy
