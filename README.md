# Expense Planner

Mobile-first personal finance planning app (Thai UI, THB, Asia/Bangkok).

**Status:** Track B1 — บัญชี email/password และ session เก็บใน MongoDB; ข้อมูลการเงินยังใช้ localStorage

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
# สร้างค่าสุ่มด้วย openssl rand -hex 32 แล้วใส่ใน SESSION_SECRET ของ .env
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

- `NEXT_PUBLIC_APP_ZONE=local`: ใช้กับการพัฒนาในเครื่อง ค่าเริ่มต้นอยู่ใน `.env.example`
- `NEXT_PUBLIC_APP_ZONE=prod`: ใช้ค่าตัวอย่างใน `.env.production.example` และกำหนด `NEXT_PUBLIC_API_URL` ของ production ตอน build/deploy; ค่าอื่นนอกเหนือจาก `local` / `prod` จะทำให้ configuration ล้มเหลว

ตัวแปร `NEXT_PUBLIC_*` เปิดเผยใน browser และฝังใน web build จึงห้ามใส่ secrets และต้อง build ใหม่เมื่อเปลี่ยนค่า `prod` ไม่ใช่การป้องกันข้อมูล: backend auth และการจำกัดสิทธิ์ยังไม่เสร็จ จึงไม่ควร deploy เพื่อเก็บข้อมูลจริง

ใช้บัญชี email/password และ session ใน MongoDB; รหัสผ่านเก็บเป็น Argon2 hash และ session cookie เป็น HttpOnly ข้อมูลการเงินยังอยู่ใน localStorage แยก key ตามบัญชี เริ่มว่าง ไม่ย้ายหรือลบข้อมูลเดิม และไม่ซิงก์ระหว่างอุปกรณ์ **การแยก key ไม่ได้ป้องกันผู้ใช้อุปกรณ์เดียวกันจากการอ่านข้อมูล** ไม่ควรใช้เก็บข้อมูลการเงินจริงจนกว่า Track B จะเชื่อมและป้องกันข้อมูลครบ ปุ่ม Google / Apple / Facebook ยังไม่เชื่อมผู้ให้บริการจริง

## Quick start (local, without Docker)

Needs a running MongoDB on `localhost:27017` (e.g. `docker compose up mongo`).

```bash
corepack enable
pnpm install
cp .env.example .env
# สร้างค่าสุ่มด้วย openssl rand -hex 32 แล้วใส่ใน SESSION_SECRET ของ .env
pnpm --filter @expense-planner/shared build   # build shared once
pnpm dev
```

`SESSION_SECRET` ต้องเป็นค่าสุ่มอย่างน้อย 32 ตัวอักษร ห้าม commit; หากเปลี่ยนค่า session เดิมจะใช้ไม่ได้ ตั้ง `CORS_ORIGIN` ให้ตรง origin ของเว็บ และ `API_INTERNAL_URL` หาก Next.js ไม่สามารถเข้าถึง API ผ่าน `localhost:API_PORT` (Docker Compose ตั้งให้อัตโนมัติ)

`pnpm dev` ต้องสมัครบัญชีและเริ่มด้วยข้อมูลว่าง (ยังมีหมวดมาตรฐานและรายชื่อธนาคาร) การรันผ่าน Docker Compose ใช้บัญชีเช่นเดียวกัน ข้อมูลเก่าในเบราว์เซอร์ไม่ถูกลบ ย้าย หรืออ่านอัตโนมัติ ข้อมูลการเงินยังไม่รองรับการแก้ไขพร้อมกันหลายแท็บ

API ตั้งใจปฏิเสธ `NODE_ENV=production` ในระยะนี้: rate limit ยังอยู่ในหน่วยความจำ instance เดียว และยังต้องตั้งค่า trusted proxy/shared rate limiter ก่อน deploy รวมทั้งยังไม่มี email verification หรือการกู้รหัสผ่าน

ทดสอบ auth กับ MongoDB ที่แยกสำหรับการทดสอบ: `pnpm --filter @expense-planner/api build` แล้วรัน `MONGODB_URI_TEST=mongodb://localhost:27017 pnpm --filter @expense-planner/api test:integration` เทสต์สร้างและลบเฉพาะฐานข้อมูลชื่อสุ่มของตัวเอง

ทดสอบ MongoDB transactions ด้วย replica set แยก (สำหรับข้อมูลทดสอบเท่านั้น ข้อมูลใน container นี้จะหายเมื่อหยุด container):

```bash
docker compose -f docker-compose.transactions.yml up -d --wait
docker compose -f docker-compose.transactions.yml exec -T mongo mongosh --quiet --eval 'rs.initiate({_id:"satang-test",members:[{_id:0,host:"localhost:27017"}]})'
TEST_MONGO_PORT=$(docker compose -f docker-compose.transactions.yml port mongo 27017 | awk -F: '{print $NF}')
pnpm --filter @expense-planner/shared build
pnpm --filter @expense-planner/api build
MONGODB_URI_TEST="mongodb://127.0.0.1:${TEST_MONGO_PORT}/?directConnection=true" pnpm --filter @expense-planner/api test:transactions
docker compose -f docker-compose.transactions.yml down
```

Replica set นี้ไม่เชื่อมกับฐานข้อมูลหลักหรือย้ายบัญชี และเปิดพอร์ตเฉพาะ localhost การเชื่อมระบบจริงยังต้องวางแผนสำรองและย้ายข้อมูลแยกต่างหาก

สำหรับเตรียมฐานข้อมูล local แยกที่เก็บข้อมูลข้ามการ restart มี `docker-compose.replica.yml` ซึ่งใช้ volume แยกจากฐานข้อมูลเดิมและเปิดพอร์ตเฉพาะ localhost ชุดนี้เป็น single-node replica set สำหรับพัฒนา ไม่ใช่การตั้งค่า production และยังไม่มีการคัดลอกบัญชีหรือข้อมูลเดิม:

```bash
docker compose -f docker-compose.replica.yml up -d --wait
docker compose -f docker-compose.replica.yml exec -T mongo mongosh --quiet --eval 'rs.initiate({_id:"satang-local",members:[{_id:0,host:"localhost:27017"}]})'
```

สั่ง `rs.initiate` เฉพาะครั้งแรก พอร์ต host เริ่มต้นคือ `27019` (เปลี่ยนด้วย `MONGO_REPLICA_PORT`) และเมื่อเชื่อมจาก host ต้องใช้ `directConnection=true` เช่น `mongodb://127.0.0.1:27019/expense_planner?directConnection=true` ห้ามเปลี่ยนการเชื่อมต่อของแอปจนกว่าจะสำรอง คัดลอก และตรวจสอบข้อมูลพร้อมยืนยันการสลับ ห้ามใช้ `down -v` เพราะจะลบ volume ของ replica set นี้

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run all apps in dev (hot reload) |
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

พัฒนา UI และเชื่อม service หลังบ้านทีละโดเมน

**กติกาของ Track A** เพื่อให้สลับไปใช้ API ได้โดยไม่ต้องรื้อ UI:
- type / zod schema ของ entity ใน A1–A4 รวมงบประมาณ อยู่ใน `packages/shared` และ local storage ใช้ type เหล่านี้เป็นสัญญาข้อมูล
- ข้อมูลที่เปลี่ยนได้ใน A1–A4 อ่านและเขียนผ่านฟังก์ชัน async `load*` / `save*` ใน `apps/web/src/local/` เท่านั้น; ข้อมูลยังใช้ localStorage แต่คืน `Promise` เหมือน service ที่ต่อ API ได้
- ข้อมูลอ้างอิงคงที่ เช่น seed รายชื่อธนาคาร อยู่ใน `packages/shared`
- local storage ตรวจข้อมูลด้วย shared schema ทั้งตอนอ่านและเขียน; ข้อมูล localStorage ที่ผิดรูปแบบจะแจ้งข้อผิดพลาด ไม่ fallback เงียบ ๆ ไปใช้ seed
- เมื่อต่อ API ให้เปลี่ยน implementation ของฟังก์ชันเหล่านี้เป็น `fetch` โดยคง schema และรูปแบบข้อมูลเดิม
- ฟังก์ชันคำนวณเงินอยู่ใน `packages/shared` (คิดเป็น satang) และต้องมีเทสต์ตั้งแต่ Track A

รายรับต่อเดือนตั้งได้ในโปรไฟล์และใช้เป็นงบรวมหน้า Planning; งบที่เหลือจะสะสมยกไปเป็นกองกลาง ใช้ข้ามหมวดได้ โดยไม่ยกยอดติดลบ คำนวณย้อนหลังตั้งแต่เดือนแรกที่มีรายการตามประวัติด้วยรายรับต่อเดือนปัจจุบัน ส่วนงบรายหมวดยังคงตั้งแยกกันได้
หน้า Planning เพิ่มหมวดรายจ่ายหลักเองได้ หมวดใหม่ถูกเก็บร่วมกับหมวดมาตรฐานและใช้ตั้งงบ/เลือกตอนบันทึกรายจ่ายได้ ชื่อหมวดต้องไม่ซ้ำกัน
หน้า Home แสดงวันครบกำหนดถัดไปของหนี้ที่ยังค้างและรายการประจำ ตั้งแต่วันนี้เป็นต้นไป เรียงตามวันที่และไม่จำกัดจำนวน กดไปหน้าชำระได้ โดยซ่อนรายการที่ชำระแล้วในเดือนปัจจุบันจนขึ้นเดือนใหม่
หน้ารายการประจำแสดงปฏิทินรายวันพร้อมจุดวันครบกำหนด กดวันที่เพื่อกรองรายการและกดซ้ำเพื่อยกเลิก โดยยอดสรุปยังเป็นยอดรวมของเดือน
แผนลงทุนตั้งวันลงทุนประจำเดือนได้แบบไม่บังคับ วันที่ 29–31 จะเลื่อนไปวันสุดท้ายเมื่อเดือนสั้นกว่า แผนที่ตั้งวันแล้วจะแสดงบนปฏิทินประจำทุกเดือน ส่วนแผนที่ยังไม่ตั้งวันแสดงแยกโดยไม่กำหนดวันให้เอง แสดงยอดลงทุนของเดือนที่เลือกและเป้าหมายหากมี โดยไม่ระบุสถานะชำระหรือรวมเป้าหมายลงทุนในยอดที่ต้องจ่าย กดบันทึกเงินลงทุนจากหน้าประจำเพื่อเปิดฟอร์มโดยใช้วันที่ตามรอบของเดือนที่เลือกได้ (แผนที่ไม่มีวันต้องเลือกวันที่เอง และเดือนอนาคตยังบันทึกไม่ได้)
การชำระหนี้คิดดอกเบี้ยรายเดือนแบบลดต้นลดดอกจากยอดคงเหลือ (อัตราต่อปี ÷ 12) และหักเฉพาะส่วนเงินต้นออกจากยอดหนี้ โดยบันทึกยอดจ่ายเต็มเป็นรายจ่าย อัตราดอกเบี้ยตามข้อมูลล่าสุดและจำนวนงวดที่ชำระแล้วไม่แสดงเมื่อไม่ทราบ
แผนลงทุนตั้งเป้าหมายเงินลงทุนสะสมและต่อเดือนได้โดยไม่บังคับ การบันทึกเงินลงทุนสร้างรายจ่ายหมวดลงทุนซึ่งเป็นประวัติชุดเดียวกันผ่าน `investmentPlanId`; เมื่อลบแผนจะลบประวัติมูลค่าประเมินแต่เก็บรายจ่ายไว้ เป้าหมายต่อเดือนไม่สร้างรายการอัตโนมัติ มูลค่าประเมินบันทึกเองหนึ่งค่าต่อวันและกำไร/ขาดทุนเทียบเงินลงทุนถึงวันประเมิน (รวมวันเดียวกัน) หากมีเงินลงทุนภายหลังจะแจ้งว่ามูลค่าอาจไม่เป็นปัจจุบัน API ในอนาคตต้องรักษาการสร้างเงินลงทุนและรายจ่ายให้สอดคล้องกัน
ข้อมูลการเงินเก็บเฉพาะในเบราว์เซอร์ และไม่รองรับการแก้ไขพร้อมกันหลายแท็บ

### Track A — UI และ localStorage

- Phase 0 — Scaffold ✅
- Phase A1 — Home + transactions + categories + payment methods + banks (ย้าย Thai bank seed ไป `packages/shared`)
- Phase A2 — Subscriptions / recurring + Calendar ✅
- Phase A3 — Loans / credit card installments / statements + calculator (flat / reducing-balance calc + tests ใน shared) ✅
- Phase A4 — Investment plans, contributions, manual valuation ✅
- Phase A5 — Auth screens: login / register / social-login buttons ✅

### Track B — Backend (NestJS + MongoDB) แล้วสลับ browser storage เป็น API

- Phase B1 — Auth (email + password) + user-scoped guards → ต่อหน้า login / register (local; production ยังไม่พร้อม)
- Phase B2 — Banks + payment methods + transactions + categories + budgets + import: API ครบแล้ว; UI เชื่อมเฉพาะหน้าธนาคาร
- Phase B3 — Subscriptions + Calendar → แทน browser storage ของ A2: API ครบแล้ว; ยังไม่เชื่อม UI
- Phase B4 — Loans / installments / statements → แทน browser storage ของ A3: API ครบแล้ว; ยังไม่เชื่อม UI
- Phase B5 — Investments → แทน browser storage ของ A4: API ครบแล้ว; ยังไม่เชื่อม UI
- Phase B6 — Social login + fly.io deploy

ยอดบนหน้าภาพรวม ปฏิทิน และเครื่องคำนวณใช้ฟังก์ชันใน `packages/shared` กับข้อมูลจาก API เหล่านี้ จึงไม่มี endpoint แยก

### MongoDB schemas สำหรับระบบหลัก

API ลงทะเบียน schema ของหมวดหมู่, วิธีจ่าย, รายการ, งบประมาณ, รายรับในโปรไฟล์, รายการประจำ, หนี้, ใบแจ้งยอด, แผนลงทุน/มูลค่าประเมิน และประวัติชำระ โดยแยกไฟล์ไว้ในโฟลเดอร์ของแต่ละโดเมนภายใต้ `apps/api/src/finance/`; บัญชีผู้ใช้อยู่ใน auth ส่วนรายชื่อธนาคารและผู้ให้บริการยังเป็นข้อมูลอ้างอิงใน shared และปฏิทิน/เครื่องคำนวณเป็นมุมมองหรือผลคำนวณ ไม่ใช่ collection ใหม่

Controller, service และ schema ของแต่ละโดเมนอยู่ในโฟลเดอร์เดียวกัน ส่วน `common/finance-write.service.ts` ใช้ transaction ร่วมกันเพื่อประสานการเขียนของบัญชีเดียวกัน

- ทุกข้อมูลการเงินมี `userId` และ index แยกตามเจ้าของ; ID ของ entity ยังคงเป็น string ตาม shared schema ส่วนเงินเป็นจำนวนเต็ม satang ภายในช่วง safe integer วันที่เป็น `YYYY-MM-DD` และมูลค่าประเมินฝังอยู่ในแผนลงทุน
- ชื่อหมวดไม่ซ้ำกันต่อผู้ใช้หลัง trim, normalize NFC และ lowercase; งบไม่ซ้ำต่อหมวด และใบแจ้งยอดไม่ซ้ำต่อหนี้/รอบบิลในบัญชีเดียวกัน
- `detail` ของวิธีจ่ายใน MongoDB อนุญาตเลขรวมไม่เกิน 4 หลักหรือข้อความทั่วไป ไม่มี field CVV; ต้องไม่ส่ง CVV หรือเลขเต็มใน field อื่น ข้อมูลวิธีจ่ายในเบราว์เซอร์ยังไม่ได้เปลี่ยนหรือย้าย ต้อง mask ก่อนเชื่อม API หรือย้ายข้อมูล
- การตรวจ shared schema และความสัมพันธ์ของยอดใช้กับ Mongoose document validation; เพื่อไม่ให้ update ข้าม validation ให้ใช้ `save()` หรือ `insertMany()` แบบไม่ใช้ lean (query update/replace และ bulkWrite ถูกปฏิเสธ) และห้ามเขียนผ่าน raw collection โดยไม่ตรวจข้อมูล การแก้ document พร้อมกันใช้ optimistic concurrency
- schema/index ไม่ใช่ระบบสิทธิ์: service ในแต่ละ phase ต้องนำ `userId` จาก session มากรองทุกคำสั่ง ตรวจว่าข้อมูลอ้างอิงเป็นของผู้ใช้เดียวกัน และใช้ transaction เมื่อมีการเปลี่ยนหลาย document ให้สำเร็จพร้อมกัน ก่อนใช้งานจริงต้องจัดการ indexes, การป้องกัน MongoDB และ replica set สำหรับ transaction

### Finance API ชุดแรก

API เหล่านี้ต้องมี session จากบัญชีที่เข้าสู่ระบบ และคำขอที่เปลี่ยนข้อมูลต้องส่ง `Origin` ที่ตรงกับ `CORS_ORIGIN`; ทุก response กำหนด `Cache-Control: no-store` ข้อมูลจะแยกตามเจ้าของใน session ไม่รับ `userId` หรือ `id` จาก request

| Method / path | การทำงาน |
| --- | --- |
| `GET /finance/banks` | รายชื่อธนาคารอ้างอิงจาก shared |
| `GET /finance/categories` | หมวดหมู่ของบัญชี เริ่มต้นเป็นรายการว่าง |
| `GET /finance/categories?withVersion=true` | หมวดหมู่ในรูป `{ data, version }` เพื่อใช้ version ที่ผู้ใช้เห็นเมื่อแก้หรือลบ |
| `POST /finance/categories` | เพิ่มหมวดด้วย `name`, `kind` และ `parent` (ไม่บังคับ); หมวดย่อยต้องอ้างชื่อหมวดหลักชนิดเดียวกันของบัญชี |
| `GET /finance/categories/:id` | หมวดของบัญชีในรูป `{ data, version }` |
| `PUT /finance/categories/:id` | แก้ด้วย field เหมือน POST และ `If-Match: "version"`; ปฏิเสธหากหมวดถูกอ้างอิง |
| `DELETE /finance/categories/:id` | ลบด้วย `If-Match: "version"`; ปฏิเสธหากหมวดถูกอ้างอิง |
| `GET /finance/payment-methods` | วิธีจ่ายของบัญชี แต่ละรายการอยู่ในรูป `{ data, version }` |
| `POST /finance/payment-methods` | เพิ่มวิธีจ่ายด้วย `name`, `detail`, `kind` และ `bankCode` (ตามชนิด) คืน `{ data, version }` |
| `PUT /finance/payment-methods/:id` | แทนข้อมูลทั้งรายการด้วย field เหมือน POST และส่ง header `If-Match: "version"` เช่น `"0"` |
| `DELETE /finance/payment-methods/:id` | ลบด้วย `If-Match: "version"`; ไม่ลบหากรายการประจำอ้างถึง และต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/transactions` | รายการของบัญชี เรียงวันที่ใหม่ก่อน |
| `GET /finance/transactions?limit=...&cursor=...` | แบ่งหน้าโดยระบุ `limit` 1–100; คืน `{ data, nextCursor }` และใช้ `nextCursor` ขอหน้าถัดไปจนเป็น `null` |
| `GET /finance/transactions?withVersion=true` | แต่ละรายการอยู่ในรูป `{ data, version, editable }`; ใช้ร่วมกับการแบ่งหน้าได้ |
| `POST /finance/transactions` | เพิ่มด้วย `name`, `category`, `date`, `amountSatang` และ `subcategory` (ไม่บังคับ); หมวดและหมวดย่อยต้องเป็นของบัญชีและตรงกับชนิดรายรับ/รายจ่าย |
| `GET /finance/transactions/:id` | รายการของบัญชีในรูป `{ data, version }` |
| `PUT /finance/transactions/:id` | แทนข้อมูลด้วย field เหมือน POST และส่ง `If-Match: "version"` |
| `DELETE /finance/transactions/:id` | ลบด้วย `If-Match: "version"` |
| `GET /finance/budgets` | งบของบัญชี แต่ละรายการอยู่ในรูป `{ data, version }` |
| `POST /finance/budgets` | ตั้งงบด้วย `category` และ `limitSatang`; หมวดต้องเป็นหมวดรายจ่ายของบัญชี ผลรวมงบหมวดย่อยต้องไม่เกินงบหมวดหลักที่ตั้งไว้ (ใช้กับ PUT ด้วย) |
| `PUT /finance/budgets/:category` | แก้งบด้วย `category` เดิมและ `limitSatang`; ส่ง `If-Match: "version"` |
| `DELETE /finance/budgets/:category` | ลบงบด้วย `If-Match: "version"` |
| `GET /finance/profile-settings` | รายรับต่อเดือนในรูป `{ data, version }`; หากยังไม่ตั้งคืน `{ data: null, version: null }` |
| `POST /finance/profile-settings` | ตั้งรายรับด้วย `monthlyIncomeSatang` เมื่อยังไม่มีข้อมูล |
| `PUT /finance/profile-settings` | เปลี่ยนรายรับด้วย `monthlyIncomeSatang` และ `If-Match: "version"` |
| `GET /finance/debts` | หนี้ของบัญชี แต่ละรายการอยู่ในรูป `{ data, version }` |
| `GET /finance/debts/:id` | หนี้ของบัญชีในรูป `{ data, version }` |
| `POST /finance/debts/:id/payments` | ชำระงวดปัจจุบันด้วย `amountSatang`, `adjustment` (ไม่บังคับ) และ `If-Match: "version"`; ต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/investment-plans` | แผนลงทุนของบัญชี แต่ละรายการอยู่ในรูป `{ data, version }` |
| `GET /finance/investment-plans/:id` | แผนลงทุนของบัญชีในรูป `{ data, version }` |
| `POST /finance/investment-plans/:id/contributions` | บันทึกเงินลงทุนด้วย `date`, `amountSatang` และ `If-Match: "version"`; ต้องใช้ replica set หรือ sharded cluster |
| `POST /finance/investment-plans` | เพิ่มแผนลงทุน |
| `PUT /finance/investment-plans/:id` | แก้แผนและมูลค่าประเมินด้วย `If-Match: "version"` |
| `DELETE /finance/investment-plans/:id` | ลบแผนด้วย `If-Match: "version"` โดยเก็บรายการรายจ่ายเดิม; ต้องใช้ replica set หรือ sharded cluster |
| `POST /finance/debts`, `PUT /finance/debts/:id` | เพิ่มหรือแก้หนี้; การแก้ต้องส่ง `If-Match: "version"` |
| `DELETE /finance/debts/:id` | ลบหนี้ด้วย `If-Match: "version"` โดยเก็บประวัติชำระและรายจ่ายเดิม; ปฏิเสธหากยังมีใบแจ้งยอด และต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/recurring-items`, `GET /finance/recurring-items/:id` | อ่านรายการประจำของบัญชีพร้อม version |
| `POST /finance/recurring-items`, `PUT /finance/recurring-items/:id`, `DELETE /finance/recurring-items/:id` | เพิ่ม แก้ หรือลบรายการประจำ; การแก้/ลบต้องส่ง `If-Match: "version"` |
| `POST /finance/recurring-items/:id/payments` | ชำระรายการประจำด้วย `dueDate` และ `If-Match: "version"`; ต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/statements`, `POST /finance/statements`, `PUT /finance/statements/:id`, `DELETE /finance/statements/:id` | อ่าน เพิ่ม แก้ หรือลบใบแจ้งยอด; การแก้/ลบต้องส่ง `If-Match: "version"` |
| `GET /finance/payments` | ประวัติชำระของบัญชี |
| `GET /finance/import/status` | ตรวจว่าบัญชีนำเข้าข้อมูลแล้วหรือไม่ |
| `POST /finance/import/preview` | ส่ง `{ expectedUserId, data }` เพื่อตรวจรูปแบบ ความสัมพันธ์ และข้อมูลที่มีอยู่ โดยยังไม่บันทึก |
| `POST /finance/import` | ส่ง `{ confirm: true, expectedUserId, data }` เพื่อนำเข้าทั้งชุดแบบ atomic; ต้องใช้ replica set หรือ sharded cluster |
| `POST /finance/import/start-fresh` | ส่ง `{ confirm: true, expectedUserId }` เพื่อสร้างหมวดเริ่มต้นแบบ atomic เฉพาะบัญชีว่าง; ต้องใช้ replica set หรือ sharded cluster |

การแก้ไขหรือลบด้วย version เก่าตอบ `409` ให้โหลดข้อมูลใหม่ก่อนลองอีกครั้ง ส่วนข้อมูลไม่ถูกต้องหรือ field เกินตอบ `400` และรายการของผู้อื่นตอบ `404` สำหรับหมวดที่เป็นภาษาไทยให้ URL-encode ค่า `:category` ห้ามส่งเลขบัญชี/บัตรเต็มหรือ CVV ในทุก field โดย API จำกัดเลขในแต่ละ field ของวิธีจ่ายไม่เกิน 4 หลักและปฏิเสธ field ที่ไม่รู้จัก ข้อจำกัดนี้ไม่สามารถแยก CVV ที่ส่งเป็นตัวเลขอย่างเดียวจากเลขท้ายได้ ผู้เรียกต้องไม่ส่ง CVV

การแบ่งหน้ารายการธุรกรรมต้องส่ง `limit` ทุกครั้ง และส่ง `cursor` เฉพาะเมื่อมี `nextCursor` จากหน้าก่อน หากไม่ส่งทั้งคู่ API ยังคงคืน array แบบเดิม การแบ่งหน้าไม่ใช่ snapshot: หากมีการแก้วันที่ เพิ่ม หรือลบรายการระหว่างโหลด ควรโหลดใหม่ตั้งแต่หน้าแรกเพื่อให้ข้อมูลเป็นปัจจุบัน

เมื่อส่ง `withVersion=true` สำหรับหมวดหรือรายการ ให้ใช้ version จากข้อมูลที่แสดงส่งใน `If-Match` เพื่อป้องกันการเขียนทับข้อมูลที่เปลี่ยนไป ส่วน `editable` บอกว่ารายการอนุญาตให้แก้หรือลบผ่าน API รายการทั่วไปได้หรือไม่ การตรวจสิทธิ์และ version ยังคงทำซ้ำเมื่อบันทึก

การแก้ไข/ลบหมวดและการลบวิธีจ่ายต้องใช้ MongoDB replica set หรือ sharded cluster หากเป็น standalone จะตอบ `503` เพื่อป้องกันการลบชนกับการสร้างรายการ หมวดจะถูกป้องกันเมื่อมีหมวดย่อย รายการ งบ หนี้ หรือรายการประจำอ้างอิง บน replica set คำสั่งเขียนข้อมูลการเงินของบัญชีเดียวกันทำงานผ่าน transaction ที่ประสานบนบัญชี ใน phase ถัดไปทุกคำสั่งเขียนและการนำเข้าต้องใช้กลไกเดียวกัน

API ชำระหนี้คำนวณยอดจากหนี้ของบัญชี ใช้วันชำระปัจจุบันในเขตเวลา Asia/Bangkok และบันทึกยอดหนี้ ประวัติชำระ และรายการรายจ่ายพร้อมกัน ประวัติชำระใหม่เก็บ `transactionId` ของรายการที่สร้าง ยอดที่ปรับเองส่งเป็น `adjustment` ประกอบด้วย `interestSatang`, `principalSatang`, `remainingBalanceSatang` ซึ่งต้องรวมและหักล้างถูกต้อง หมวดหนี้หรือหมวดสำรอง `อื่น ๆ` ต้องมีอยู่ในบัญชี การส่ง version เดิมซ้ำตอบ `409` และการชำระยังไม่เปลี่ยนยอดใบแจ้งยอด หน้าหนี้ยังไม่ได้เชื่อม API นี้

API บันทึกเงินลงทุนตรวจว่าแผนและหมวดหลัก `ลงทุน` เป็นของบัญชี วันลงทุนไม่เกินวันปัจจุบันใน Asia/Bangkok และยอดรวมไม่เกิน safe integer จากนั้นเพิ่ม version ของแผนและสร้างรายการรายจ่ายใน transaction เดียวกัน การส่ง version เดิมซ้ำตอบ `409` หน้าลงทุนยังไม่ได้เชื่อม API นี้

API ชำระรายการประจำบันทึกสถานะรอบ ประวัติชำระ และรายจ่ายใน transaction เดียวกัน โดยปฏิเสธรอบที่ชำระแล้วหรือเก่ากว่ารอบล่าสุด และตรวจว่าวันอยู่ในรอบรายเดือน/รายปี หน้ารายการประจำยังไม่ได้เชื่อม API นี้

API นำเข้ารับ JSON ได้ไม่เกิน 5 MB ตรวจว่า `expectedUserId` ตรงกับ session และตรวจซ้ำภายใน transaction โดยหยุดเมื่อบัญชีมีข้อมูลการเงินอยู่แล้วหรือพบข้อมูลขัดแย้ง ต้องปิดเลขวิธีจ่ายก่อนส่ง และไม่ส่ง CVV การนำเข้าไม่ลบข้อมูลในเบราว์เซอร์ รายการเก่าที่ไม่ทราบที่มาจะยังแก้ไขหรือลบผ่าน API รายการทั่วไปไม่ได้เพื่อป้องกันข้อมูลชำระที่เกี่ยวข้อง หน้าจอยังไม่เรียก API นำเข้านี้

หน้าธนาคารอ่านรายชื่อจาก API แล้ว ส่วนข้อมูลการเงินอื่นใน UI ยังใช้ browser storage หมวดมาตรฐานไม่ถูกสร้างใน API อัตโนมัติ: การเลือกเริ่มใหม่จะทำให้การนำเข้าข้อมูลเดิมถูกปฏิเสธเพราะบัญชีมีข้อมูลแล้ว จึงต้องตัดสินใจก่อนเรียก API นี้ หน้าจอยังไม่ได้เรียก API เริ่มใหม่ การแก้ไขหรือลบรายการทั่วไปอนุญาตเฉพาะรายการที่สร้างแบบ manual ผ่าน API นี้ รายการจากการชำระ การลงทุน หรือรายการเก่าที่ไม่ทราบที่มาจะถูกปฏิเสธเพื่อไม่ให้ข้อมูลที่เกี่ยวข้องคลาดเคลื่อน

หน้าโปรไฟล์มีปุ่มตรวจรูปแบบข้อมูลการเงินของบัญชีในเบราว์เซอร์และแสดงจำนวนรายการโดยไม่ส่ง แก้ไข หรือลบข้อมูล ปุ่มตรวจความขัดแย้งแยกต่างหากส่งข้อมูลที่ปิดเลขวิธีจ่ายแล้วไปตรวจใน API โดยยังไม่บันทึกหรือนำเข้าข้อมูล
