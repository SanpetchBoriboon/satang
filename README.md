# Expense Planner

Mobile-first personal finance planning app (Thai UI, THB, Asia/Bangkok).

**Status:** Track A (UI-first) — หน้าเว็บทำงานบน mock + localStorage, API มีแค่ `/health`.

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

ทำ UI ให้ครบทุกฟีเจอร์ก่อน (บน mock) แล้วค่อยต่อ service หลังบ้านทีละโดเมน

**กติกาของ Track A** เพื่อให้สลับไปใช้ API ได้โดยไม่ต้องรื้อ UI:
- type / zod schema ของทุก entity อยู่ใน `packages/shared` และ mock ต้องใช้ type เหล่านี้ เพื่อให้ schema เหล่านี้เป็นสัญญาของ API ด้วย
- ทุกหน้าอ่านและเขียนข้อมูลผ่านฟังก์ชัน `load*` / `save*` ใน `apps/web/src/mock/` เท่านั้น ฟังก์ชันพวกนี้คือจุดเดียวที่ต้องเปลี่ยนเป็น fetch ตอนต่อ API
- ฟังก์ชันคำนวณเงินอยู่ใน `packages/shared` (คิดเป็น satang) และต้องมีเทสต์ตั้งแต่ Track A

### Track A — UI (mock + localStorage)

- Phase 0 — Scaffold ✅
- Phase A1 — Home + transactions + categories + payment methods + banks (ย้าย Thai bank seed ไป `packages/shared`)
- Phase A2 — Subscriptions / recurring + Calendar
- Phase A3 — Loans / credit card installments / statements + calculator (flat / reducing-balance calc + tests ใน shared) ✅
- Phase A4 — Investment plans, contributions, manual valuation
- Phase A5 — Auth screens: login / register / social-login buttons (UI only, mock session)

### Track B — Backend (NestJS + MongoDB) แล้วสลับ mock เป็น API

- Phase B1 — Auth (email + password) + user-scoped guards → ต่อหน้า login / register
- Phase B2 — Banks seed + payment methods + transactions + categories → แทน mock ของ A1
- Phase B3 — Subscriptions + Calendar → แทน mock ของ A2
- Phase B4 — Loans / installments / statements → แทน mock ของ A3
- Phase B5 — Investments → แทน mock ของ A4
- Phase B6 — Social login + fly.io deploy
