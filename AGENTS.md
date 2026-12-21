# AGENTS.md — Working agreement

This repo follows the **Ponytail** ruleset: write less code.

## Before writing any new code, climb this ladder and stop at the first rung that works

1. Is the feature actually required by the spec? If not, skip it.
2. Does the language / standard library already do it?
3. Does the platform (browser, Node, MongoDB, Next.js, NestJS) already do it?
4. Does an existing dependency already in the repo do it?
5. Only then write the smallest new code.

## Rules

- The stack is **FIXED**. Do not swap or add frameworks; Ponytail applies to code, not architecture.
- Prefer built-ins: `<input type="date">`, `Intl.NumberFormat` / `Intl.DateTimeFormat`
  (th-TH, THB, Asia/Bangkok), NestJS guards/pipes/interceptors, Mongoose schema validation,
  HeroUI components, Next.js route handlers and server components.
- Add a new npm package only when no rung above works, and say why in the PR notes.
- No speculative abstractions: no generic repositories, no base classes, no feature flags,
  no config for things that have one value.
- Every deliberate shortcut gets a comment: `// ponytail: <what> -> <upgrade path>`.

## NEVER simplify

- money calculations (exact)
- auth / session security
- input validation at API boundaries
- data-loss handling
- accessibility (labels, focus, contrast, 44px targets)

Write tests for the calculation code.

## Per-phase discipline

- Keep each phase's diff small.
- List files created and dependencies added at the end of every phase.
- STOP after each phase for review.

## Stack

- Monorepo: pnpm workspaces + Turborepo
  - `apps/web` — Next.js (App Router, TypeScript), HeroUI, Tailwind
  - `apps/api` — NestJS (TypeScript), Mongoose, class-validator, Swagger
  - `packages/shared` — shared types, zod schemas, finance calc, Thai bank seed list
- Database: MongoDB
- Local dev: Docker Compose (web, api, mongo), hot reload
- Deploy: fly.io (one fly.toml + Dockerfile per app, secrets via `fly secrets`, MongoDB Atlas)

## Money

Money is stored as **integer satang** (baht x 100) — never floats.
All calculation functions live in `packages/shared` and take/return satang.
