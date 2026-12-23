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
- type / zod schema ของ entity ใน A1–A4 รวมงบประมาณ อยู่ใน `packages/shared` และ mock ใช้ type เหล่านี้เป็นสัญญาข้อมูล
- ข้อมูลที่เปลี่ยนได้ใน A1–A4 อ่านและเขียนผ่านฟังก์ชัน async `load*` / `save*` ใน `apps/web/src/mock/` เท่านั้น; mock ปัจจุบันใช้ localStorage แต่คืน `Promise` เหมือน service ที่ต่อ API ได้
- ข้อมูลอ้างอิงคงที่ เช่น seed รายชื่อธนาคาร อยู่ใน `packages/shared`
- mock ตรวจข้อมูลด้วย shared schema ทั้งตอนอ่านและเขียน; ข้อมูล localStorage ที่ผิดรูปแบบจะแจ้งข้อผิดพลาด ไม่ fallback เงียบ ๆ ไปใช้ seed
- เมื่อต่อ API ให้เปลี่ยน implementation ของฟังก์ชันเหล่านี้เป็น `fetch` โดยคง schema และรูปแบบข้อมูลเดิม
- ฟังก์ชันคำนวณเงินอยู่ใน `packages/shared` (คิดเป็น satang) และต้องมีเทสต์ตั้งแต่ Track A

รายรับต่อเดือนตั้งได้ในโปรไฟล์และใช้เป็นงบรวมหน้า Planning; งบที่เหลือจะสะสมยกไปเป็นกองกลาง ใช้ข้ามหมวดได้ โดยไม่ยกยอดติดลบ คำนวณย้อนหลังตั้งแต่เดือนแรกที่มีรายการตามประวัติด้วยรายรับต่อเดือนปัจจุบัน ส่วนงบรายหมวดยังคงตั้งแยกกันได้
หน้า Planning เพิ่มหมวดรายจ่ายหลักเองได้ หมวดใหม่ถูกเก็บร่วมกับหมวดมาตรฐานและใช้ตั้งงบ/เลือกตอนบันทึกรายจ่ายได้ ชื่อหมวดต้องไม่ซ้ำกัน
หน้า Home แสดงวันครบกำหนดถัดไปของหนี้ที่ยังค้างและรายการประจำ ตั้งแต่วันนี้เป็นต้นไป เรียงตามวันที่และไม่จำกัดจำนวน กดไปหน้าชำระได้ โดยซ่อนรายการที่ชำระแล้วในเดือนปัจจุบันจนขึ้นเดือนใหม่
หน้ารายการประจำแสดงปฏิทินรายวันพร้อมจุดวันครบกำหนด กดวันที่เพื่อกรองรายการและกดซ้ำเพื่อยกเลิก โดยยอดสรุปยังเป็นยอดรวมของเดือน
แผนลงทุนตั้งวันลงทุนประจำเดือนได้แบบไม่บังคับ วันที่ 29–31 จะเลื่อนไปวันสุดท้ายเมื่อเดือนสั้นกว่า แผนที่ตั้งวันแล้วจะแสดงบนปฏิทินประจำทุกเดือน ส่วนแผนที่ยังไม่ตั้งวันแสดงแยกโดยไม่กำหนดวันให้เอง แสดงยอดลงทุนของเดือนที่เลือกและเป้าหมายหากมี โดยไม่ระบุสถานะชำระหรือรวมเป้าหมายลงทุนในยอดที่ต้องจ่าย กดบันทึกเงินลงทุนจากหน้าประจำเพื่อเปิดฟอร์มโดยใช้วันที่ตามรอบของเดือนที่เลือกได้ (แผนที่ไม่มีวันต้องเลือกวันที่เอง และเดือนอนาคตยังบันทึกไม่ได้)
ข้อมูล mock รายจ่ายประจำชุดปัจจุบันใช้รายจ่ายทั่วไป ฿19,228.00 และ Internet & mobile package ฿977.90 (3 รายการย่อย) พร้อมหนี้ผ่อน 6 รายการตามยอดที่ผู้ใช้ให้มา: KBank, TTB, Umeplus, iPhoneAir 36 งวด, UOB Express และ LinkBK 39 งวด ยอดค่างวดรวม ฿22,780.00 และยอดคงเหลือรวม ฿762,039.89; รายจ่ายรวมต่อเดือน ฿42,985.90 จากรายรับ ฿47,300.00 เหลือ ฿4,314.10 การชำระหนี้คิดดอกเบี้ยรายเดือนแบบลดต้นลดดอกจากยอดคงเหลือ (อัตราต่อปี ÷ 12) และหักเฉพาะส่วนเงินต้นออกจากยอดหนี้ โดยบันทึกยอดจ่ายเต็มเป็นรายจ่าย อัตราดอกเบี้ยตามข้อมูลล่าสุดและจำนวนงวดที่ชำระแล้วไม่แสดงเมื่อไม่ทราบ วันครบกำหนดตัวอย่างคือ 23 ธ.ค. 2026
แผนลงทุนตั้งเป้าหมายเงินลงทุนสะสมและต่อเดือนได้โดยไม่บังคับ การบันทึกเงินลงทุนสร้างรายจ่ายหมวดลงทุนซึ่งเป็นประวัติชุดเดียวกันผ่าน `investmentPlanId`; เมื่อลบแผนจะลบประวัติมูลค่าประเมินแต่เก็บรายจ่ายไว้ เป้าหมายต่อเดือนไม่สร้างรายการอัตโนมัติ มูลค่าประเมินบันทึกเองหนึ่งค่าต่อวันและกำไร/ขาดทุนเทียบเงินลงทุนถึงวันประเมิน (รวมวันเดียวกัน) หากมีเงินลงทุนภายหลังจะแจ้งว่ามูลค่าอาจไม่เป็นปัจจุบัน API ในอนาคตต้องรักษาการสร้างเงินลงทุนและรายจ่ายให้สอดคล้องกัน
เมื่อยังไม่มีแผนลงทุน สามารถกดเพิ่มข้อมูลตัวอย่างได้ โดยจะสร้างแผนและรายจ่ายตัวอย่างซึ่งมีผลต่อยอดรายจ่ายและงบจริงใน mock; ปุ่มลบข้อมูลตัวอย่างจะลบเฉพาะแผนและรายจ่ายตัวอย่าง ส่วนรายการที่เพิ่มเองยังคงอยู่ การลบแผนด้วยปุ่มลบแผนปกติยังเก็บรายจ่ายไว้เช่นเดียวกับแผนอื่น
ข้อมูล mock เก็บเฉพาะในเบราว์เซอร์ และไม่รองรับการแก้ไขพร้อมกันหลายแท็บ

### Track A — UI (mock + localStorage)

- Phase 0 — Scaffold ✅
- Phase A1 — Home + transactions + categories + payment methods + banks (ย้าย Thai bank seed ไป `packages/shared`)
- Phase A2 — Subscriptions / recurring + Calendar ✅
- Phase A3 — Loans / credit card installments / statements + calculator (flat / reducing-balance calc + tests ใน shared) ✅
- Phase A4 — Investment plans, contributions, manual valuation ✅
- Phase A5 — Auth screens: login / register / social-login buttons (UI only, mock session)

### Track B — Backend (NestJS + MongoDB) แล้วสลับ mock เป็น API

- Phase B1 — Auth (email + password) + user-scoped guards → ต่อหน้า login / register
- Phase B2 — Banks seed + payment methods + transactions + categories → แทน mock ของ A1
- Phase B3 — Subscriptions + Calendar → แทน mock ของ A2
- Phase B4 — Loans / installments / statements → แทน mock ของ A3
- Phase B5 — Investments → แทน mock ของ A4
- Phase B6 — Social login + fly.io deploy
