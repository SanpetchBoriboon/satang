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

หน้า Landing อยู่ที่ `/` และหน้าภาพรวมอยู่ที่ `/dashboard`; สถานะ API `/health` แสดงในโปรไฟล์

หน้าภาพรวมแสดงยอดรวมจากทุกรายการ ส่วนงบประมาณและรายจ่ายแยกตามหมวดใช้รายการของเดือนปัจจุบัน โดยงบหมวดหลักใช้ค่าที่ตั้งไว้หรือผลรวมงบหมวดย่อยเช่นเดียวกับหน้าวางแผน

ภาษาเริ่มต้นคือภาษาไทย (`th-TH`) ข้อความของหน้าภาพรวม เมนูหลัก และฟอร์มเพิ่มรายการอยู่ใน `apps/web/src/i18n/th.ts`; หน้าที่เหลือยังทยอยย้ายข้อความ และยังไม่มีตัวเลือกเปลี่ยนภาษา

## Environment zones

- `NEXT_PUBLIC_APP_ZONE=local`: ใช้กับการพัฒนาในเครื่อง ค่าเริ่มต้นอยู่ใน `.env.example`; session สาธิตเปิดเฉพาะ `pnpm dev:mockup`
- `NEXT_PUBLIC_APP_ZONE=prod`: ปิด session สาธิต ใช้ค่าตัวอย่างใน `.env.production.example` และกำหนด `NEXT_PUBLIC_API_URL` ของ production ตอน build/deploy หากไม่กำหนด zone จะปิด session สาธิตเช่นกัน; ค่าอื่นนอกเหนือจาก `local` / `prod` จะทำให้ configuration ล้มเหลว

ตัวแปร `NEXT_PUBLIC_*` เปิดเผยใน browser และฝังใน web build จึงห้ามใส่ secrets และต้อง build ใหม่เมื่อเปลี่ยนค่า `prod` ไม่ใช่การป้องกันข้อมูล: backend auth และการจำกัดสิทธิ์ยังไม่เสร็จ จึงไม่ควร deploy เพื่อเก็บข้อมูลจริง

Auth ใน A5 เป็นการสาธิต UI เฉพาะ mockup ไม่ตรวจสอบบัญชี ไม่สร้างบัญชีจริง ไม่บันทึกรหัสผ่าน และไม่ป้องกัน route หรือข้อมูล ห้ามใช้รหัสผ่านจริง session เป็นเพียงสถานะใน `sessionStorage` ของแท็บปัจจุบัน; ข้อมูลการเงินใน localStorage ไม่ได้ผูกกับบัญชีหรือแยกตาม zone และการออกจากระบบตัวอย่างไม่ได้ลบข้อมูล ปุ่ม Google / Apple / Facebook ยังไม่เชื่อมผู้ให้บริการจริง
เมื่อเข้าใช้งานตัวอย่างจะไป `/dashboard` และเมื่อออกจากระบบตัวอย่างจะกลับหน้า Landing ที่ `/`

ข้อมูลสำหรับเข้าสู่ระบบ mockup: อีเมล `test@example.com` และรหัสผ่าน `mockup123` โดยยังใช้อีเมลและรหัสผ่านอื่นได้เช่นเดิม เพราะระบบไม่ได้ตรวจสอบบัญชี

## Quick start (local, without Docker)

Needs a running MongoDB on `localhost:27017` (e.g. `docker compose up mongo`).

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm --filter @expense-planner/shared build   # build shared once
pnpm dev                                       # ข้อมูล local ว่าง ไม่มี login จำลอง
# หรือ pnpm dev:mockup                         # ข้อมูลตัวอย่างและ login จำลอง
```

`pnpm dev` เริ่มด้วยข้อมูลผู้ใช้ว่าง (ยังมีหมวดมาตรฐานและรายชื่อธนาคาร) ส่วน `pnpm dev:mockup` ต้องใช้ `NEXT_PUBLIC_APP_ZONE=local` และเริ่มด้วยข้อมูลตัวอย่างเดิม การรันผ่าน Docker Compose ใช้โหมด local ว่าง

ทั้งสองโหมดเก็บข้อมูลแยกกันใน localStorage ของ origin เดียวกัน และเก็บคงอยู่เมื่อรีสตาร์ต ข้อมูลเก่าก่อนแยกโหมดจะไม่ถูกลบ ย้าย หรืออ่านอัตโนมัติ ทั้งสองโหมดยังเป็น UI บน browser storage ไม่ใช่บัญชีจริง และไม่รองรับการแก้ไขพร้อมกันหลายแท็บ

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run all apps in dev (hot reload) |
| `pnpm dev:mockup` | Run dev with isolated sample data and demo session |
| `pnpm build` | Build all packages/apps |
| `pnpm typecheck` | Type-check all packages/apps |
| `pnpm test` | Run workspace tests |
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
ในโหมด mockup เมื่อยังไม่มีแผนลงทุน สามารถกดเพิ่มข้อมูลตัวอย่างได้ โดยจะสร้างแผนและรายจ่ายตัวอย่างซึ่งมีผลต่อยอดรายจ่ายและงบใน mockup; ปุ่มลบข้อมูลตัวอย่างจะลบเฉพาะแผนและรายจ่ายตัวอย่าง ส่วนรายการที่เพิ่มเองยังคงอยู่ การลบแผนด้วยปุ่มลบแผนปกติยังเก็บรายจ่ายไว้เช่นเดียวกับแผนอื่น
ข้อมูล mock เก็บเฉพาะในเบราว์เซอร์ และไม่รองรับการแก้ไขพร้อมกันหลายแท็บ

### Track A — UI (mock + localStorage)

- Phase 0 — Scaffold ✅
- Phase A1 — Home + transactions + categories + payment methods + banks (ย้าย Thai bank seed ไป `packages/shared`)
- Phase A2 — Subscriptions / recurring + Calendar ✅
- Phase A3 — Loans / credit card installments / statements + calculator (flat / reducing-balance calc + tests ใน shared) ✅
- Phase A4 — Investment plans, contributions, manual valuation ✅
- Phase A5 — Auth screens: login / register / social-login buttons (UI only, mock session) ✅

### Track B — Backend (NestJS + MongoDB) แล้วสลับ mock เป็น API

- Phase B1 — Auth (email + password) + user-scoped guards → ต่อหน้า login / register
- Phase B2 — Banks seed + payment methods + transactions + categories → แทน mock ของ A1
- Phase B3 — Subscriptions + Calendar → แทน mock ของ A2
- Phase B4 — Loans / installments / statements → แทน mock ของ A3
- Phase B5 — Investments → แทน mock ของ A4
- Phase B6 — Social login + fly.io deploy
