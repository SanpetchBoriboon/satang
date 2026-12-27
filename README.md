# Satang

Mobile-first personal finance planning app (Thai UI, THB, Asia/Bangkok).

**Status:** Track B6 — บัญชี session และข้อมูลการเงินทั้งหมดเก็บใน MongoDB ผ่าน API

## Stack

| App | Tech |
| --- | --- |
| `apps/web` | Next.js (App Router, TS), HeroUI, Tailwind |
| `apps/api` | NestJS (TS), Mongoose, class-validator |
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

หลังเพิ่มหรืออัปเดต dependency ให้รัน `docker compose up --build -V` เพื่อสร้าง image และ `node_modules` ใน container ใหม่ ข้อมูลใน MongoDB ไม่หาย

พอร์ตทั้งหมดกำหนดที่ `.env` (`WEB_PORT` / `API_PORT` / `MONGO_PORT`) เป็นแหล่งเดียว และถูกใช้ทั้ง `docker compose` และ `pnpm dev` บน host

หน้า Landing อยู่ที่ `/` และหน้าภาพรวมอยู่ที่ `/dashboard`; สถานะ API `/health` แสดงในโปรไฟล์

หน้าภาพรวมแสดงยอดรวมจากทุกรายการ รายจ่ายแยกตามหมวดใช้รายการของเดือนปัจจุบัน ส่วนงบประมาณใช้รอบเงินเดือนปัจจุบัน โดยงบหมวดหลักใช้ค่าที่ตั้งไว้หรือผลรวมงบหมวดย่อยเช่นเดียวกับหน้าวางแผน หมวดที่มีรายจ่ายแต่ยังไม่ตั้งงบจะแสดงด้วย และกดแต่ละหมวดเพื่อดูชื่อรายการได้

ภาษาเริ่มต้นคือภาษาไทย เปลี่ยนเป็น English ได้ที่โปรไฟล์ → ทั่วไป (จำไว้ต่อเบราว์เซอร์) ข้อความสองภาษาใช้ `t(ไทย, อังกฤษ)` จาก `apps/web/src/i18n/index.ts` และข้อความที่ใช้ร่วมกันอยู่ใน `apps/web/src/i18n/messages.ts`

## Environment zones

- `NEXT_PUBLIC_APP_ZONE=local`: ใช้กับการพัฒนาในเครื่อง ค่าเริ่มต้นอยู่ใน `.env.example`
- `NEXT_PUBLIC_APP_ZONE=prod`: ใช้ค่าตัวอย่างใน `.env.production.example`; ค่าอื่นนอกเหนือจาก `local` / `prod` จะทำให้ configuration ล้มเหลว

ตัวแปร `NEXT_PUBLIC_*` เปิดเผยใน browser และฝังใน web build จึงห้ามใส่ secrets และต้อง build ใหม่เมื่อเปลี่ยนค่า

ใช้บัญชี email/password และ session ใน MongoDB; รหัสผ่านเก็บเป็น Argon2 hash และ session cookie เป็น HttpOnly มีอายุ 7 วันและต่ออายุใหม่ทุกครั้งที่ใช้งาน ข้อมูลการเงินเก็บใน MongoDB แยกตามบัญชี เข้าสู่ระบบด้วย Google ได้เมื่อตั้งค่า Firebase แล้ว

## เข้าสู่ระบบด้วย Google (Firebase)

Firebase ใช้ยืนยันบัญชี Google เท่านั้น API ตรวจ ID token แล้วสร้าง session ของตัวเอง ไม่ต้องใช้ service account

**ในเครื่อง** ใช้ Firebase Emulator (service `firebase` ใน `docker-compose.yml` พอร์ต 9099) ค่าใน `.env.example` พร้อมใช้ ไม่ต้องมีโปรเจกต์ Firebase กดปุ่ม Google แล้วเลือก "Add new account" เพื่อสร้างบัญชีทดสอบได้เลย หากรัน `pnpm dev` ให้เปิด Emulator ด้วย `docker compose up -d firebase` ชื่อโปรเจกต์ต้องขึ้นต้นด้วย `demo-` เพราะ API ยอมรับ token ที่ไม่มีลายเซ็นของ Emulator เฉพาะโปรเจกต์แบบนี้ และไม่รับเลยเมื่อ `NODE_ENV=production`

**Production** ใช้โปรเจกต์จริง:

1. เปิด Authentication > Sign-in method > Google ใน [Firebase console](https://console.firebase.google.com)
2. ใส่ค่าของ Web app จาก Project settings ใน environment ของ production: `NEXT_PUBLIC_FIREBASE_API_KEY` (`apiKey`), `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (`authDomain`) และ `FIREBASE_PROJECT_ID` (`projectId`)
3. เพิ่มโดเมนของเว็บใน Authentication > Settings > Authorized domains

ถ้าไม่ใส่ค่า ปุ่ม Google จะไม่แสดง หากอีเมล Google ตรงกับบัญชีที่มีอยู่ ต้องใส่รหัสผ่านเดิมหนึ่งครั้งเพื่อเชื่อม เพราะอีเมลของบัญชีรหัสผ่านยังไม่ผ่านการยืนยัน

## ฐานข้อมูล production (MongoDB Atlas)

ในเครื่องใช้ MongoDB ของ Docker Compose ส่วน production ใช้ Atlas ฐานชื่อ `satang` โดยตั้ง `MONGODB_URI` ผ่าน `fly secrets` ตามรูปแบบใน `.env.production.example` ห้าม commit ค่าจริง API จะไม่เริ่มทำงานใน production หากไม่ได้ตั้งค่านี้

## Deploy (fly.io)

เว็บ (`satang`) เปิดสาธารณะ ส่วน API (`satang-api`) อยู่ในเครือข่ายภายในและเข้าถึงผ่านเว็บเท่านั้น **ห้ามเพิ่ม public IP ให้ API** เพราะ API เชื่อ IP ของผู้ใช้จาก header ที่เว็บส่งมา

1. คัดลอก `.env.production.example` เป็น `.env.production.local` แล้วใส่ค่าจริง (ไฟล์นี้ไม่ขึ้น git)
2. ครั้งแรกเท่านั้น: `fly apps create satang-api`
3. `pnpm run deploy:api` แล้วตามด้วย `pnpm run deploy:web`

สคริปต์ส่ง `MONGODB_URI` และ `SESSION_SECRET` เป็น Fly secrets ผ่าน stdin และหยุดเมื่อค่าที่จำเป็นว่าง หลัง deploy ครั้งแรกให้ตรวจด้วย `fly ips list -a satang-api` ว่ามีเฉพาะ IP แบบ private

### Release ผ่าน GitHub Actions

`npm run release` (บน branch `main` ที่ไม่มีงานค้าง) ใช้ [release-it](.release-it.json) ถามเลขเวอร์ชันแล้ว commit, สร้าง tag `vX.Y.Z` และ push จากนั้น [release.yml](.github/workflows/release.yml) จะ test, build และ deploy ทั้ง API และเว็บ การ push `main` เฉย ๆ ไม่ build และไม่ deploy ถ้าไม่ต้องการให้ถาม ใช้ `npm run release -- patch --ci` (หรือ `minor`/`major`)

ตั้งค่า GitHub secrets ครั้งเดียว:

```bash
grep -E '^(MONGODB_URI|SESSION_SECRET|CORS_ORIGIN|FIREBASE_PROJECT_ID|NEXT_PUBLIC_FIREBASE_API_KEY|NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN)=' .env.production.local | gh secret set -f -
fly tokens create org -o personal -x 8760h | gh secret set FLY_API_TOKEN  # หมดอายุใน 1 ปี
```

Atlas ต้องอนุญาตการเชื่อมต่อจาก Fly และต้องสร้างแอป `satang` กับ `satang-api` ไว้ก่อน (`fly apps create`)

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

ครั้งแรกที่บัญชีเข้าใช้ หน้าเว็บให้เลือกนำเข้าข้อมูลเดิมของเบราว์เซอร์หรือเริ่มใหม่ด้วยหมวดมาตรฐาน (เฉพาะหมวดหลัก หมวดย่อยเพิ่มเองได้) และวิธีจ่ายเริ่มต้น เงินสด พร้อมเพย์ และ Shopee Pay Later ซึ่งแก้ไขหรือลบได้ การนำเข้าจะใช้วิธีจ่ายจากข้อมูลเดิมโดยไม่เพิ่มค่าเริ่มต้น เลือกได้ครั้งเดียวต่อบัญชี การนำเข้าตรวจความขัดแย้งและให้ยืนยันก่อนเสมอ ปิดเลขบัญชี/บัตรให้เหลือ 4 ตัวท้ายก่อนส่ง และไม่แก้หรือลบข้อมูลเดิมในเบราว์เซอร์

Rate limit ของการเข้าสู่ระบบนับใน MongoDB จึงใช้ร่วมกันทุกเครื่อง ยังไม่มี email verification หรือการกู้รหัสผ่านสำหรับบัญชีรหัสผ่าน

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

Replica set นี้ไม่เชื่อมกับฐานข้อมูลหลัก และเปิดพอร์ตเฉพาะ localhost

`mongo` ใน `docker-compose.yml` เป็น single-node replica set (`satang`) และตั้งค่าตัวเองอัตโนมัติครั้งแรกที่เริ่ม จึงต้องใส่ `directConnection=true` ใน `MONGODB_URI` ชุดนี้ใช้สำหรับพัฒนา ไม่ใช่การตั้งค่า production หรือระบบสำรอง ห้ามใช้ `docker compose down -v` เพราะจะลบ volume ข้อมูล (volume ใช้ชื่อเดิม `expense-planner_mongo-data` และเปิดพอร์ต MongoDB เฉพาะ localhost) หากใช้ฐานเดิมที่เป็น standalone ให้สำรองก่อนแล้วสั่ง `docker compose up -d mongo` ข้อมูลใน volume เดิมจะยังอยู่ ส่วน `docker-compose.replica.yml` เป็น replica set แยกสำหรับทดสอบ

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run all apps in dev (hot reload) |
| `pnpm seed` | Load `mock/paymentrecords/*.json` into the local MongoDB (login password `password123`) |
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

**กติกาข้อมูล:**
- type / zod schema ของ entity ใน A1–A4 รวมงบประมาณ อยู่ใน `packages/shared` และใช้เป็นสัญญาข้อมูลระหว่างเว็บกับ API
- หน้าเว็บอ่านและเขียนข้อมูลการเงินผ่าน `apps/web/src/lib/finance-api.ts` เท่านั้น ซึ่งส่ง version ของข้อมูลที่ผู้ใช้เห็นกลับไปทุกครั้งที่แก้หรือลบ และเก็บผลการอ่านไว้ในหน่วยความจำไม่เกิน 10 นาทีหรือจนกว่าจะมีการเขียน
- ข้อมูลอ้างอิงคงที่ เช่น seed รายชื่อธนาคาร อยู่ใน `packages/shared`
- `apps/web/src/local/finance-import.ts` อ่าน localStorage ของรุ่นก่อนเพื่อนำเข้าเท่านั้น ข้อมูลที่ผิดรูปแบบจะหยุดการนำเข้า
- ฟังก์ชันคำนวณเงินอยู่ใน `packages/shared` (คิดเป็น satang) และต้องมีเทสต์ตั้งแต่ Track A

### การทำงานของแอป

วันเงินเดือนเข้า (วันที่ 1–31) ตั้งได้ที่ จัดการข้อมูลบน desktop หรือโปรไฟล์บนมือถือ งบจะเริ่มรอบใหม่ทุกวันนั้น หากยังไม่ตั้งจะแสดงวันที่ 1 และนับตามเดือนปฏิทินโดยไม่บันทึกค่าอัตโนมัติ และใช้งบรายหมวดชุดเดียวทุกเดือน เงินที่วางแผนได้ของรอบคือรายรับทุกรายการในรอบ (รายรับลงวันที่ล่วงหน้านับเมื่อถึงวัน) บวกยอดยกมาจากประวัติทั้งหมด ซึ่งติดลบได้ งบรายหมวดตั้งใหม่ทุกรอบและแก้ได้เฉพาะรอบปัจจุบัน งบที่ตั้งไว้ก่อนมีวันเงินเดือนเข้าจะเป็นของรอบแรก การเปลี่ยนวันมีผลกับรอบถัดไป โดยรอบปัจจุบันยาวไปจนถึงวันใหม่

เพิ่มหมวดรายจ่ายและรายรับ ทั้งหมวดหลักและหมวดย่อย ได้ที่ จัดการข้อมูล → หมวดหมู่บน desktop หรือ โปรไฟล์ → หมวดหมู่บนมือถือ หมวดใหม่ถูกเก็บร่วมกับหมวดมาตรฐานและใช้ตั้งงบ (เฉพาะรายจ่าย)/เลือกตอนบันทึกรายการได้ ชื่อหมวดต้องไม่ซ้ำกัน แก้ชื่อหรือลบได้จากปุ่มดินสอของแต่ละหมวด การเปลี่ยนชื่อจะอัปเดตรายการ งบ รายจ่ายประจำ หนี้ และหมวดย่อยตามไปด้วย การลบหมวดหลักจะลบหมวดย่อยและงบของหมวดนั้น แล้วย้ายรายการ รายจ่ายประจำ และหนี้ไปหมวด `อื่น ๆ` (รายรับใช้ `รายได้อื่น`) ส่วนการลบหมวดย่อย รายการยังอยู่ในหมวดหลักเดิม หมวด `ผ่อนชำระ`, `สมาชิกรายเดือน`, `ลงทุน`, `อื่น ๆ` และ `รายได้อื่น` ระบบใช้งานอยู่ จึงแก้หรือลบไม่ได้

ขนาดตัวอักษร (เล็ก ปกติ ใหญ่ ใหญ่มาก) เลือกได้ที่โปรไฟล์ → ทั่วไป จำไว้ต่อเบราว์เซอร์เช่นเดียวกับธีม

รายการรับจ่ายเลือกวิธีชำระจากที่บันทึกไว้ใน จัดการข้อมูล → วิธีจ่ายบน desktop หรือ โปรไฟล์ → วิธีจ่ายบนมือถือ (บัตรเครดิตและจ่ายทีหลังเฉพาะรายจ่าย) ชนิดและธนาคารตามวิธีที่เลือก ส่วนพร้อมเพย์เลือกธนาคารตอนบันทึกได้ บัตรเครดิตตั้งวันตัดยอด วันเรียกเก็บ และวันชำระได้ถึง (ไม่บังคับ)

รายการบัตรเครดิตเข้าบิลวันเรียกเก็บแรกหลังวันซื้อ (ซื้อตรงวันเรียกเก็บเข้าบิลเดือนถัดไป; วันตัดยอดไม่ได้ใช้คำนวณ) ครบกำหนดตามวันชำระได้ถึง หรือวันเรียกเก็บถ้าไม่ได้ตั้ง และค้างอยู่จนกว่าจะกดชำระในหน้ารายจ่ายที่จะถึง ซึ่งจ่ายทั้งบิลหรือเลือกบางรายการ และระบุวันที่ชำระได้ ก่อนชำระจะไม่ขึ้นหน้ารายการ และไม่นับในยอดรวมหรืองบ เมื่อชำระแล้วจะนับเป็นรายจ่ายตามหมวดในวันที่ชำระ แสดงเป็นแถวสรุปเดียวที่กดดูรายการและยกเลิกการชำระได้ รายการที่ชำระแล้วลบไม่ได้และแก้ได้แค่หมวดหมู่ รายการประจำที่จะเข้าบิลถัดไปแสดงเป็นการคาดการณ์ซึ่งยังชำระไม่ได้ รายการที่ระบุบัตรไม่ได้จะแสดงแยกโดยไม่เดาบัตร เมื่อมีบิลที่ถึงวันเรียกเก็บแล้วและยังไม่ชำระ (รวมที่เลยกำหนด) จะมีจุดแดงที่เมนูรายการและแท็บรายจ่ายที่จะถึง

หน้าภาพรวมแสดงรายการล่าสุด รายการครบกำหนดในเดือนนี้หรือค้างชำระ และประวัติการชำระอย่างละไม่เกิน 5 รายการ หากมีมากกว่านั้นกดดูทั้งหมดได้ รายการครบกำหนดเรียงตามวันครบกำหนดโดยรายการค้างเก่าสุดขึ้นก่อน ส่วนประวัติเรียงตามวันที่ชำระล่าสุด ยอดรวมประวัติยังเป็นยอดรวมทั้งเดือนแม้จะแสดงเพียงบางรายการ กดรายการเพื่อดูรายละเอียดและไปหน้าที่เกี่ยวข้องได้

หน้ารายการประจำแสดงปฏิทินรายวันพร้อมจุดวันครบกำหนด กดวันที่เพื่อกรองรายการและกดซ้ำเพื่อยกเลิก โดยยอดสรุปยังเป็นยอดรวมของเดือน กรองรายการเป็น ทั้งหมด / จ่ายแล้ว / ค้างจ่าย ได้ (แผนลงทุนแสดงเฉพาะใน “ทั้งหมด”)

แผนลงทุนตั้งวันลงทุนประจำเดือนได้แบบไม่บังคับ วันที่ 29–31 จะเลื่อนไปวันสุดท้ายเมื่อเดือนสั้นกว่า แผนที่ตั้งวันแล้วจะแสดงบนปฏิทินประจำทุกเดือน ส่วนแผนที่ยังไม่ตั้งวันแสดงแยกโดยไม่กำหนดวันให้เอง แสดงยอดลงทุนของเดือนที่เลือกและเป้าหมายหากมี โดยไม่ระบุสถานะชำระหรือรวมเป้าหมายลงทุนในยอดที่ต้องจ่าย กดบันทึกเงินลงทุนจากหน้าประจำเพื่อเปิดฟอร์มโดยใช้วันที่ตามรอบของเดือนที่เลือกได้ (แผนที่ไม่มีวันต้องเลือกวันที่เอง และเดือนอนาคตยังบันทึกไม่ได้)

การชำระหนี้คิดดอกเบี้ยรายเดือนแบบลดต้นลดดอกจากยอดคงเหลือ (อัตราต่อปี ÷ 12) และหักเฉพาะส่วนเงินต้นออกจากยอดหนี้ โดยบันทึกยอดจ่ายเต็มเป็นรายจ่าย อัตราดอกเบี้ยตามข้อมูลล่าสุดและจำนวนงวดที่ชำระแล้วไม่แสดงเมื่อไม่ทราบ

แผนลงทุนตั้งเป้าหมายเงินลงทุนสะสมและต่อเดือนได้โดยไม่บังคับ และกรอกเงินที่ลงทุนอยู่ก่อนแล้ว (`initialSatang`) ได้ ซึ่งนับในยอดสะสมและกำไร/ขาดทุน แต่ไม่สร้างรายจ่ายและไม่นับเป็นยอดของเดือนใด การบันทึกเงินลงทุนสร้างรายจ่ายหมวดลงทุนซึ่งเป็นประวัติชุดเดียวกันผ่าน `investmentPlanId`; เมื่อลบแผนจะลบประวัติมูลค่าประเมินแต่เก็บรายจ่ายไว้ เป้าหมายต่อเดือนไม่สร้างรายการอัตโนมัติ มูลค่าประเมินบันทึกเองหนึ่งค่าต่อวันและกำไร/ขาดทุนเทียบเงินลงทุนถึงวันประเมิน (รวมวันเดียวกัน) หากมีเงินลงทุนภายหลังจะแจ้งว่ามูลค่าอาจไม่เป็นปัจจุบัน API ในอนาคตต้องรักษาการสร้างเงินลงทุนและรายจ่ายให้สอดคล้องกัน

เมื่อข้อมูลถูกแก้จากแท็บหรืออุปกรณ์อื่น การบันทึกทับจะถูกปฏิเสธ ฟอร์มยังเปิดพร้อมข้อมูลที่กรอก และรายการจะโหลดใหม่

### Track A — UI

- Phase 0 — Scaffold ✅
- Phase A1 — Home + transactions + categories + payment methods + banks (ย้าย Thai bank seed ไป `packages/shared`) ✅
- Phase A2 — Subscriptions / recurring + Calendar ✅
- Phase A3 — Loans / credit card installments / statements + calculator (flat / reducing-balance calc + tests ใน shared) ✅
- Phase A4 — Investment plans, contributions, manual valuation ✅
- Phase A5 — Auth screens: login / register / social-login buttons ✅

### Track B — Backend (NestJS + MongoDB)

- Phase B1 — Auth (email + password) + user-scoped guards → ต่อหน้า login / register ✅
- Phase B2 — Banks + payment methods + transactions + categories + budgets + import ✅
- Phase B3 — Subscriptions + Calendar ✅
- Phase B4 — Loans / installments / statements ✅
- Phase B5 — Investments ✅
- Phase B6 — Google sign-in ผ่าน Firebase ✅ / ไฟล์ deploy สำหรับ fly.io + MongoDB Atlas ✅

ยอดบนหน้าภาพรวม ปฏิทิน และเครื่องคำนวณใช้ฟังก์ชันใน `packages/shared` กับข้อมูลจาก API เหล่านี้ จึงไม่มี endpoint แยก

### MongoDB schemas สำหรับระบบหลัก

API ลงทะเบียน schema ของหมวดหมู่, วิธีจ่าย, รายการ, งบประมาณ, รายรับในโปรไฟล์, รายการประจำ, หนี้, ใบแจ้งยอด, แผนลงทุน/มูลค่าประเมิน และประวัติชำระ โดยแยกไฟล์ไว้ในโฟลเดอร์ของแต่ละโดเมนภายใต้ `apps/api/src/finance/`; บัญชีผู้ใช้อยู่ใน auth ส่วนรายชื่อธนาคารและผู้ให้บริการยังเป็นข้อมูลอ้างอิงใน shared และปฏิทิน/เครื่องคำนวณเป็นมุมมองหรือผลคำนวณ ไม่ใช่ collection ใหม่

Controller, service และ schema ของแต่ละโดเมนอยู่ในโฟลเดอร์เดียวกัน ส่วน `common/finance-write.service.ts` ใช้ transaction ร่วมกันเพื่อประสานการเขียนของบัญชีเดียวกัน

- ทุกข้อมูลการเงินมี `userId` และ index แยกตามเจ้าของ; ID ของ entity ยังคงเป็น string ตาม shared schema ส่วนเงินเป็นจำนวนเต็ม satang ภายในช่วง safe integer วันที่เป็น `YYYY-MM-DD` และมูลค่าประเมินฝังอยู่ในแผนลงทุน
- ชื่อหมวดไม่ซ้ำกันต่อผู้ใช้หลัง trim, normalize NFC และ lowercase; งบไม่ซ้ำต่อหมวดในรอบเดียวกัน และใบแจ้งยอดไม่ซ้ำต่อหนี้/รอบบิลในบัญชีเดียวกัน
- `detail` ของวิธีจ่ายใน MongoDB อนุญาตเลขรวมไม่เกิน 4 หลักหรือข้อความทั่วไป ไม่มี field CVV; ต้องไม่ส่ง CVV หรือเลขเต็มใน field อื่น หน้าเว็บ mask เลขก่อนส่งทุกครั้ง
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
| `PUT /finance/categories/:id` | แก้ด้วย field เหมือน POST และ `If-Match: "version"`; เปลี่ยนชื่อจะอัปเดตข้อมูลที่อ้างถึงตาม, ปฏิเสธการเปลี่ยน `kind`/`parent` ของหมวดที่ถูกอ้างอิง และปฏิเสธหมวดระบบ |
| `DELETE /finance/categories/:id` | ลบด้วย `If-Match: "version"`; ย้ายข้อมูลที่อ้างถึงและลบหมวดย่อยกับงบ, ปฏิเสธหมวดระบบ |
| `GET /finance/payment-methods` | วิธีจ่ายของบัญชี แต่ละรายการอยู่ในรูป `{ data, version }` |
| `POST /finance/payment-methods` | เพิ่มวิธีจ่ายด้วย `name`, `detail` (ไม่บังคับ), `kind` และ `bankCode` (ตามชนิด) รวมถึง `statementDay`, `dueDay`, `paymentDeadlineDay` (ไม่บังคับ; `paymentDeadlineDay` ใช้กับบัตรที่ตั้งสองวันแรกแล้ว) คืน `{ data, version }` |
| `PUT /finance/payment-methods/:id` | แทนข้อมูลทั้งรายการด้วย field เหมือน POST และส่ง header `If-Match: "version"` เช่น `"0"` |
| `DELETE /finance/payment-methods/:id` | ลบด้วย `If-Match: "version"`; ไม่ลบหากรายการประจำอ้างถึง และต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/transactions` | รายการของบัญชี เรียงวันที่ใหม่ก่อน |
| `GET /finance/transactions?limit=...&cursor=...` | แบ่งหน้าโดยระบุ `limit` 1–100; คืน `{ data, nextCursor }` และใช้ `nextCursor` ขอหน้าถัดไปจนเป็น `null` |
| `GET /finance/transactions?withVersion=true` | แต่ละรายการอยู่ในรูป `{ data, version, editable }`; ใช้ร่วมกับการแบ่งหน้าได้ |
| `POST /finance/transactions` | เพิ่มด้วย `name`, `category`, `date`, `amountSatang` และ `subcategory`, `paymentKind`, `bankCode`, `paymentMethodId` (ไม่บังคับ); หมวดและหมวดย่อยต้องเป็นของบัญชีและตรงกับชนิดรายรับ/รายจ่าย |
| `GET /finance/transactions/:id` | รายการของบัญชีในรูป `{ data, version }` |
| `PUT /finance/transactions/:id` | แทนข้อมูลด้วย field เหมือน POST และส่ง `If-Match: "version"` |
| `DELETE /finance/transactions/:id` | ลบด้วย `If-Match: "version"` |
| `POST /finance/card-payments` | ชำระรายการบัตรของวิธีจ่ายเดียวกันด้วย `{ paidDate, items: [{ id, version }] }` สูงสุด 500 รายการ คืน `{ cardPaymentId }`; ต้องใช้ replica set หรือ sharded cluster |
| `DELETE /finance/card-payments/:id` | ยกเลิกการชำระตาม `cardPaymentId` ให้รายการกลับเป็นยังไม่ชำระ; ต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/budgets` | งบของรอบปัจจุบัน หรือรอบที่มีวันที่ `?periodStart=YYYY-MM-DD` แต่ละรายการอยู่ในรูป `{ data, version }` (POST/PUT/DELETE มีผลกับรอบปัจจุบันเท่านั้น) |
| `POST /finance/budgets` | ตั้งงบด้วย `category` และ `limitSatang`; หมวดต้องเป็นหมวดรายจ่ายของบัญชี ผลรวมงบหมวดย่อยต้องไม่เกินงบหมวดหลักที่ตั้งไว้ (ใช้กับ PUT ด้วย) |
| `PUT /finance/budgets/:category` | แก้งบด้วย `category` เดิมและ `limitSatang`; ส่ง `If-Match: "version"` |
| `DELETE /finance/budgets/:category` | ลบงบด้วย `If-Match: "version"` |
| `GET /finance/budget-cycle` | อ่านประวัติวันเริ่มรอบในรูป `{ data, version }`; หากยังไม่ตั้งคืน `{ data: null, version: null }` |
| `POST /finance/budget-cycle` | ตั้งวันเริ่มรอบด้วย `startDay` จำนวนเต็ม 1–31 เมื่อยังไม่มีข้อมูล |
| `PUT /finance/budget-cycle` | เปลี่ยนวันเริ่มรอบด้วย `startDay` และ `If-Match: "version"` โดยเก็บประวัติรอบเดิม |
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
| `POST /finance/recurring-items/:id/payments` | ชำระรายการประจำด้วย `dueDate` และ `If-Match: "version"`; วันครบกำหนดต้องตรงรอบและไม่ก่อนวันครบกำหนดถัดไป; ต้องใช้ replica set หรือ sharded cluster |
| `GET /finance/statements`, `POST /finance/statements`, `PUT /finance/statements/:id`, `DELETE /finance/statements/:id` | อ่าน เพิ่ม แก้ หรือลบใบแจ้งยอด; การแก้/ลบต้องส่ง `If-Match: "version"` |
| `GET /finance/payments` | ประวัติชำระของบัญชี |
| `GET /finance/import/status` | คืน `{ imported, needsSetup }`; `needsSetup` เป็นจริงเมื่อบัญชียังไม่มีข้อมูลการเงินและยังไม่เคยนำเข้า |
| `POST /finance/import/preview` | ส่ง `{ expectedUserId, data }` เพื่อตรวจรูปแบบ ความสัมพันธ์ และข้อมูลที่มีอยู่ โดยยังไม่บันทึก |
| `POST /finance/import` | ส่ง `{ confirm: true, expectedUserId, data }` เพื่อนำเข้าทั้งชุดแบบ atomic; ต้องใช้ replica set หรือ sharded cluster |
| `POST /finance/import/start-fresh` | ส่ง `{ confirm: true, expectedUserId }` เพื่อสร้างหมวดและวิธีจ่ายเริ่มต้นแบบ atomic เฉพาะบัญชีว่าง; ต้องใช้ replica set หรือ sharded cluster |

การแก้ไขหรือลบด้วย version เก่าตอบ `409` ให้โหลดข้อมูลใหม่ก่อนลองอีกครั้ง ส่วนข้อมูลไม่ถูกต้องหรือ field เกินตอบ `400` และรายการของผู้อื่นตอบ `404` สำหรับหมวดที่เป็นภาษาไทยให้ URL-encode ค่า `:category` ห้ามส่งเลขบัญชี/บัตรเต็มหรือ CVV ในทุก field โดย API จำกัดเลขในแต่ละ field ของวิธีจ่ายไม่เกิน 4 หลักและปฏิเสธ field ที่ไม่รู้จัก ข้อจำกัดนี้ไม่สามารถแยก CVV ที่ส่งเป็นตัวเลขอย่างเดียวจากเลขท้ายได้ ผู้เรียกต้องไม่ส่ง CVV

API วันเริ่มรอบใช้วันที่ปัจจุบันใน Asia/Bangkok วันเริ่มที่ไม่มีในเดือนนั้นใช้วันสุดท้ายของเดือน การเปลี่ยนวันขยายรอบปัจจุบันถึงวันเริ่มใหม่หลังวันสิ้นสุดเดิม งบเก็บแยกตามรอบ (`periodStart`; ไม่มีค่า = รอบแรก) และตอนเริ่ม API จะเปลี่ยน unique index เดิมของงบให้เอง

การแบ่งหน้ารายการธุรกรรมต้องส่ง `limit` ทุกครั้ง และส่ง `cursor` เฉพาะเมื่อมี `nextCursor` จากหน้าก่อน หากไม่ส่งทั้งคู่ API ยังคงคืน array แบบเดิม การแบ่งหน้าไม่ใช่ snapshot: หากมีการแก้วันที่ เพิ่ม หรือลบรายการระหว่างโหลด ควรโหลดใหม่ตั้งแต่หน้าแรกเพื่อให้ข้อมูลเป็นปัจจุบัน

เมื่อส่ง `withVersion=true` สำหรับหมวดหรือรายการ ให้ใช้ version จากข้อมูลที่แสดงส่งใน `If-Match` เพื่อป้องกันการเขียนทับข้อมูลที่เปลี่ยนไป ส่วน `editable` บอกว่ารายการอนุญาตให้แก้หรือลบผ่าน API รายการทั่วไปได้หรือไม่ การตรวจสิทธิ์และ version ยังคงทำซ้ำเมื่อบันทึก

การแก้ไข/ลบหมวดและการลบวิธีจ่ายต้องใช้ MongoDB replica set หรือ sharded cluster หากเป็น standalone จะตอบ `503` เพื่อป้องกันการลบชนกับการสร้างรายการ การเปลี่ยน `kind`/`parent` ของหมวดจะถูกป้องกันเมื่อมีหมวดย่อย รายการ งบของรอบปัจจุบัน หนี้ หรือรายการประจำอ้างอิง บน replica set คำสั่งเขียนข้อมูลการเงินของบัญชีเดียวกันทำงานผ่าน transaction ที่ประสานบนบัญชี ใน phase ถัดไปทุกคำสั่งเขียนและการนำเข้าต้องใช้กลไกเดียวกัน

API ชำระหนี้คำนวณยอดจากหนี้ของบัญชี ใช้วันชำระปัจจุบันในเขตเวลา Asia/Bangkok และบันทึกยอดหนี้ ประวัติชำระ และรายการรายจ่ายพร้อมกัน ประวัติชำระใหม่เก็บ `transactionId` ของรายการที่สร้าง ยอดที่ปรับเองส่งเป็น `adjustment` ประกอบด้วย `interestSatang`, `principalSatang`, `remainingBalanceSatang` ซึ่งต้องรวมและหักล้างถูกต้อง หมวดหนี้หรือหมวดสำรอง `อื่น ๆ` ต้องมีอยู่ในบัญชี การส่ง version เดิมซ้ำตอบ `409` และการชำระยังไม่เปลี่ยนยอดใบแจ้งยอด

API บันทึกเงินลงทุนตรวจว่าแผนและหมวดหลัก `ลงทุน` เป็นของบัญชี วันลงทุนไม่เกินวันปัจจุบันใน Asia/Bangkok และยอดรวมไม่เกิน safe integer จากนั้นเพิ่ม version ของแผนและสร้างรายการรายจ่ายใน transaction เดียวกัน การส่ง version เดิมซ้ำตอบ `409`

API ชำระรายการประจำบันทึกสถานะรอบ ประวัติชำระ และรายจ่ายใน transaction เดียวกัน โดยปฏิเสธรอบที่ชำระแล้วหรือเก่ากว่ารอบล่าสุด และตรวจว่าวันอยู่ในรอบรายเดือน/รายปี

รายการประจำที่เปิด “ตัดชำระอัตโนมัติ” หรือจ่ายด้วยบัตรเครดิต เว็บจะบันทึกเป็นรายจ่ายเมื่อถึงกำหนดตอนเปิดแอป (และทันทีหลังบันทึกรายการ) รวมทุกรอบที่ค้าง โดยลงวันที่ตามวันครบกำหนด จึงเข้ารอบบิลบัตรเครดิตตามวันนั้น รายการบัตรจึงไม่มีการกดจ่ายรายตัว ให้ชำระรวมที่บิลบัตร การบันทึกนี้ไม่ได้ตัดเงินจริง และรายจ่ายที่บันทึกแล้วลบไม่ได้ ถ้าไม่มีใครเปิดแอปจะยังไม่บันทึก

แท็บรายจ่ายประจำ (ไม่นับรายการบัตร) และแท็บภาระหนี้ (ที่ยังมียอดคงเหลือ) มีจุดแดงเมื่อมีรายการค้างที่ครบกำหนดในเดือนนี้หรือเลยกำหนดแล้ว (ไม่เตือนรายการของเดือนถัดไป) จุดที่เมนูรายการรวมทั้งสองแท็บนี้กับบิลบัตร

API นำเข้ารับ JSON ได้ไม่เกิน 5 MB ตรวจว่า `expectedUserId` ตรงกับ session และตรวจซ้ำภายใน transaction โดยหยุดเมื่อบัญชีมีข้อมูลการเงินอยู่แล้วหรือพบข้อมูลขัดแย้ง ต้องปิดเลขวิธีจ่ายก่อนส่ง และไม่ส่ง CVV การนำเข้าไม่ลบข้อมูลในเบราว์เซอร์ รายการเก่าที่ไม่ทราบที่มาจะยังแก้ไขหรือลบผ่าน API รายการทั่วไปไม่ได้เพื่อป้องกันข้อมูลชำระที่เกี่ยวข้อง

หมวดมาตรฐานไม่ถูกสร้างใน API อัตโนมัติ: การเลือกเริ่มใหม่จะทำให้การนำเข้าข้อมูลเดิมถูกปฏิเสธเพราะบัญชีมีข้อมูลแล้ว จึงต้องตัดสินใจก่อนเรียก API นี้ การแก้ไขหรือลบรายการทั่วไปอนุญาตเฉพาะรายการที่สร้างแบบ manual ผ่าน API นี้ รายการจากการชำระ การลงทุน หรือรายการเก่าที่ไม่ทราบที่มาจะถูกปฏิเสธเพื่อไม่ให้ข้อมูลที่เกี่ยวข้องคลาดเคลื่อน
