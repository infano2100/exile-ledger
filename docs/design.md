# Exile Ledger: Design v0.2

สถานะ: รอรีวิว

## ภาพรวม

    GGG API --(ทุกชั่วโมง)--> app (Next.js) --> Neon (PostgreSQL)
                                 |
                                 +-- cache ในหน่วยความจำ
                                 |
    browser ---------------------+  หน้าเว็บ และ /api

- Next.js (App Router) แอปเดียว ทำทั้งหน้าเว็บ, API และงานดึงข้อมูล ใช้เวอร์ชัน stable ล่าสุด ณ Task 2
- Docker Compose มี service เดียวคือ `app` ส่วน DB อยู่ที่ Neon
- เปิดเฉพาะ `127.0.0.1` เพราะไม่มีระบบ login: ตอน dev ใช้ `next dev -H 127.0.0.1`, production build นอก Docker ใช้ `next start -H 127.0.0.1` (ใส่ `-H` ไว้ใน npm script ทั้ง `dev` และ `start`) ส่วน Docker ให้ `HOSTNAME=0.0.0.0` ใน container แล้ว publish port ที่ `127.0.0.1` เท่านั้น
- รันเป็น server ที่เปิดค้างไว้ process เดียว ไม่รองรับ serverless

### โครงสร้าง

    src/app/                 หน้าเว็บ และ route handlers ใน app/api/
    src/server/              logic เป็น TypeScript ธรรมดา ไม่ import Next.js
    src/instrumentation.ts   ตรวจ config และเริ่มงานดึงข้อมูล

### ทำไมเลือก Next.js (เปลี่ยนจาก NestJS + React/Vite เมื่อ 26 ธ.ค. 2026)

แอปมีผู้ใช้คนเดียว หน้าเดียว และ API 3 ตัว แอปเดียวจึงดูแลง่ายกว่า สิ่งที่ต้องแลกคืองานเบื้องหลังและ cache ต้องจัดการเอง (ดูหัวข้อ "การดึงข้อมูล" และ "Cache และโควตา Neon")

## สิ่งที่พบจากข้อมูลจริง

ตรวจเมื่อ 26 ธ.ค. 2026 จากชั่วโมง `1798272000` (26 ธ.ค. 08:00 UTC)

| เรื่อง | ผล |
|---|---|
| URL | `https://web.poecdn.com/api/currency-exchange/poe2/<id>` |
| ค่า `league` | `Conquerors of Wraeclast` |
| Divine Orb | `Metadata/Items/Currency/CurrencyModValues` |
| Exalted Orb | `Metadata/Items/Currency/CurrencyAddModToRare` |
| ขนาด | ราว 3.5 MB ต่อชั่วโมง เพราะรวมทุกลีกและทุกคู่ |
| `next_change_id` | id + 3600 |
| ไม่ส่ง id | ได้ชั่วโมงแรกของประวัติ (ธ.ค. 2024) ซึ่งว่างเปล่า |

ข้อควรระวัง:

- **ต้องเทียบ ID แบบตรงตัว** เพราะ Greater Exalted Orb คือ `CurrencyAddModToRare2` ถ้าใช้ `startsWith` หรือ `includes` จะปนกัน
- **ต้องเทียบชื่อลีกแบบตรงตัว** เพราะ response เดียวมีหลายลีก
- **ห้ามพึ่งลำดับใน `market_pair`** ให้อ่าน volume ด้วย item ID

ยืนยันแล้วใน Task 1 (`scripts/probe.mjs`, ชั่วโมง `1798279200` = 26 ธ.ค. 2026 10:00 UTC):

- **แถว Divine/Exalted ของลีกปัจจุบัน:** มี 1 แถว (Divine 14,019 / Exalted 4,880,490) ราคา 348.13 ใกล้เคียง poe.ninja ที่แสดง 342 ตอนตรวจ (คนละช่วงเวลา ต่างราว 1.8%)
- **id คือเวลาเริ่มของชั่วโมงข้อมูล:** ชั่วโมง 10:00 มีข้อมูล ส่วน id 11:00 ที่ยังไม่จบตอบ HTTP 404 พร้อม `{"next_change_id": <id เดิม>, "markets": []}`
- **id ที่เก่ากว่าประวัติ** (`1699999200`): ตอบ HTTP 200, `markets` ว่าง และ `next_change_id` ข้ามไปที่ `1733515200` (6 ธ.ค. 2024)
- ลีกใน response: `Conquerors of Wraeclast`, `HC Conquerors of Wraeclast`, `Early Access`, `Standard` และลีกส่วนตัว
- ขนาดราว 3.8 MB หลังแตก gzip (4,540 ตลาด)
- ไม่พบ header `X-Rate-Limit-*` และ `Retry-After` ใน response ที่ตรวจ

ยังยืนยันไม่ได้: response เมื่อขอ id ที่ GGG ลบไปแล้วจริง เพราะยังไม่รู้ว่ามี id ไหนถูกลบ ผลของ id ที่เก่ากว่าประวัติเป็นเพียงกรณีใกล้เคียง

## Database

ตารางเดียว:

```sql
CREATE TABLE price_hour (
  league         text        NOT NULL,
  hour_start     timestamptz NOT NULL,
  divine_volume  bigint      NOT NULL CHECK (divine_volume >= 0),
  exalted_volume bigint      NOT NULL CHECK (exalted_volume >= 0),
  fetched_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (league, hour_start)
);
```

- **เก็บ volume ไม่เก็บราคา** ราคาคำนวณได้เสมอ และเปลี่ยนสูตรภายหลังได้โดยไม่ต้องดึงใหม่
- **ชั่วโมงที่ดึงแล้วแต่ไม่มีการแลก** บันทึก volume เป็น 0 ราคาเป็น `null`
- **ชั่วโมงที่ยังไม่ได้ดึง** ไม่มีแถว จึงแยกจากกรณีข้างบนได้
- `INSERT ... ON CONFLICT (league, hour_start) DO UPDATE` ทำให้ดึงซ้ำได้ (AC1)
- ไม่เก็บ JSON ดิบ เพราะ 3.5 MB ต่อชั่วโมงจะทำให้ 1 GB เต็มในราว 12 วัน
- ใช้ Drizzle กับ driver `pg` โค้ดอยู่ใน `src/server/db/` ไฟล์ migration อยู่ใน `drizzle/` และรันด้วย `npm run db:migrate` (ผู้ใช้สั่งเอง แอปไม่รัน migration ตอนเริ่ม)

## การดึงข้อมูล

ทำงานเมื่อ cache เป็น `ready` ครั้งแรก และทุกชั่วโมงที่นาที 5 (ต้องรอ cache ก่อน ไม่อย่างนั้นการโหลด cache อาจเขียนทับข้อมูลที่เพิ่งดึงมา)

การเริ่มงาน:

- `register()` ใน `instrumentation.ts` เริ่มงานเฉพาะเมื่อ `NEXT_RUNTIME === 'nodejs'`
- ห้าม `await` การตามเก็บใน `register()` เพราะ server จะยังไม่รับ request จนกว่าฟังก์ชันนี้จะจบ
- กันการเริ่มตัวตั้งเวลาซ้ำด้วยตัวแปรใน `globalThis` (โหมด dev โหลดโค้ดใหม่ได้)
- เอกสาร Next.js ไม่ได้กล่าวถึงการตั้งเวลาใน `register()` จึงต้องพิสูจน์ใน Task 5 ด้วย production build

ลำดับในแต่ละรอบ:

1. หา id ถัดไป = `hour_start` ล่าสุดใน DB + 1 ชม. ถ้ายังไม่มีข้อมูลใช้ `BACKFILL_START_ID`
2. ถ้าชั่วโมงนั้นยังไม่จบ ให้หยุด
3. เรียก API ถ้า `next_change_id` เท่ากับ id ที่ส่ง และ `markets` ว่าง แปลว่าถึงปลายแล้ว ให้หยุดโดยไม่บันทึก กรณีนี้ API ตอบ HTTP 404 และไม่ถือเป็น error
4. หาแถวที่ลีกและคู่ตรงกัน ถ้าไม่มีให้ใช้ volume 0
5. บันทึก DB สำเร็จแล้วค่อยอัปเดต cache
6. ไปต่อที่ `next_change_id` โดยเว้นอย่างน้อย 2 วินาทีต่อ request

กติกา:

- ถ้า `next_change_id` ข้ามไปเกิน 1 ชม. ให้ทำตาม และเขียน log warning ช่วงที่หายจะเป็นช่องว่างในกราฟ
- ถ้า `markets` ว่างทั้ง response และ `next_change_id` ข้ามเกิน 1 ชม. แปลว่า GGG ไม่มีข้อมูลชั่วโมงนั้น ไม่บันทึก (ไม่ให้ปนกับชั่วโมงที่ไม่มีการแลก) แล้วข้ามไปตาม `next_change_id`
- 429: รอตาม `Retry-After` ถ้าไม่มี header รอ 60 วินาที ลองใหม่ไม่เกิน 3 ครั้ง แล้วรอรอบถัดไป (AC4)
- 5xx, timeout หรือต่อไม่ได้: ลองใหม่ 3 ครั้ง เว้น 2, 4 และ 8 วินาที แล้วรอรอบถัดไป (AC4)
- ถ้า 5xx มี `Retry-After` ให้รอตามค่าที่นานกว่าระหว่างค่านั้นกับ backoff และยังมีผลกับรอบถัดไปแม้ลองครบแล้ว
- timeout ต่อ request คือ 30 วินาที
- 4xx อื่น (รวม 404 ที่ไม่ตรงกับข้อ 3): ไม่ลองซ้ำ เขียน log error
- response ผิดรูปแบบ (ตรวจด้วย Zod): ไม่บันทึก ไม่ข้ามชั่วโมง รวมถึง `next_change_id` ที่ไม่มากกว่า id ที่ส่ง (ยกเว้นกรณีถึงปลายในข้อ 3)

Rate limit (ใช้กับทุก response):

- `X-Rate-Limit-Rules` บอกชื่อกฎ เช่น `client` แต่ละกฎมี `X-Rate-Limit-{rule}` เป็น `max:period:restriction` และ `X-Rate-Limit-{rule}-State` เป็น `hits:period:activeRestriction` (หน่วยวินาที หลายช่วงคั่นด้วย `,`)
- ถ้า `hits` ถึง `max` ให้รอครบ `period` ก่อน request ถัดไป ถ้า `activeRestriction` มากกว่า 0 ให้รอตามนั้น เมื่อเข้าหลายข้อให้ใช้ค่าที่นานที่สุด
- เวลาที่ต้องรอยังมีผลกับรอบถัดไปด้วย ตอน probe ยังไม่พบ header เหล่านี้ จึงทดสอบกับตัวอย่างตามเอกสาร GGG
- มี flag กันรอบซ้อนกัน

ถ้าลีกหายไปจาก response ทั้งหมด ให้เขียน log warning เพราะอาจตั้งชื่อลีกผิดหรือลีกจบแล้ว

## Cache และโควตา Neon

Neon หลับหลังว่าง 5 นาที ถ้ามีอะไรแตะ DB ตลอด compute 0.25 CU จะใช้ราว 180 CU-hours ต่อเดือน ซึ่งเกินโควตา 100

- โหลดข้อมูลทั้งลีกเข้า cache ครั้งเดียวตอนเริ่ม (ลีก 4 เดือนมีราว 2,900 แถว)
- endpoint ทุกตัวอ่านจาก cache เท่านั้น
- cache มีสถานะ `loading` หรือ `ready` เป็น `ready` เมื่อโหลดจาก DB สำเร็จ แม้ไม่มีแถวเลย จึงแยก "ยังโหลดไม่เสร็จ" ออกจาก "ไม่มีข้อมูล" ได้
- โหลดไม่สำเร็จให้คงสถานะ `loading` แล้วลองใหม่แบบ exponential backoff ห่างกันไม่เกิน 5 นาที โดยไม่ต้องรอรอบรายชั่วโมง
- เก็บ cache ใน `globalThis` เพราะเอกสาร Next.js ไม่รับประกันว่า `instrumentation` กับ route handler ใช้ module instance เดียวกัน
- route handler ตั้ง `export const dynamic = 'force-dynamic'` เพื่อไม่ให้ Next.js คืนผลเก่า และไม่เปิด Cache Components
- การ render หน้าเว็บห้าม query DB หน้าเว็บอ่านข้อมูลผ่าน `/api` เท่านั้น
- `/api/health` ห้ามแตะ DB
- pool ปิด connection ที่ว่างเร็ว และตั้ง connect timeout 15 วินาที เผื่อ DB เพิ่งตื่น

แบบนี้ DB ตื่นชั่วโมงละครั้ง ประมาณ 15-20 CU-hours ต่อเดือน

## API

ระหว่างที่ cache ยังเป็น `loading` ทั้ง `summary` และ `history` ตอบ HTTP 503 พร้อม header `Retry-After: 5` และ body `{ "status": "loading" }` (`range` ผิดยังตอบ 400) ส่วน `health` ตอบตามปกติ

### `GET /api/price/summary`

```json
{
  "league": "Conquerors of Wraeclast",
  "price": 386.42,
  "priceHour": "2026-12-26T08:00:00Z",
  "change24hPct": -2.15,
  "divineVolume": 1200,
  "exaltedVolume": 463704,
  "dataThrough": "2026-12-26T09:00:00Z",
  "isStale": false
}
```

ตัวเลขข้างบนเป็นตัวอย่าง

- `price` มาจากชั่วโมงล่าสุดที่มีการแลก
- `change24hPct` เทียบกับ 24 ชม. ก่อน `priceHour` ถ้าชั่วโมงนั้นไม่มีราคา ให้ย้อนหาได้อีก 3 ชม. ถ้ายังไม่มีคืน `null`
- `dataThrough` คือเวลาสิ้นสุดของชั่วโมงล่าสุดที่ดึงแล้ว
- `isStale` เป็นจริงเมื่อเวลาปัจจุบันเกิน `dataThrough` มากกว่า 3 ชม. (AC5)
- ยังไม่มีข้อมูล: ตอบ 200 โดย field ข้อมูลเป็น `null` และ `isStale: true`

### `GET /api/price/history?range=24h|7d|league`

```json
{
  "range": "24h",
  "points": [
    { "hour": "2026-12-26T07:00:00Z", "price": 389.1, "divineVolume": 980 },
    { "hour": "2026-12-26T08:00:00Z", "price": null, "divineVolume": 0 }
  ]
}
```

- คืนครบทุกชั่วโมงในช่วง ชั่วโมงที่ขาดหรือไม่มีการแลกเป็น `null` (AC3)
- ช่วงนับย้อนจาก `dataThrough`
- `range` ผิดตอบ 400

### `GET /api/health`

ตอบ `{ "status": "ok" }`

## หน้าเว็บ

หน้าเดียว ใช้ React 19, Ant Design 5 (ผ่าน `@ant-design/nextjs-registry`), TanStack Query และ Recharts ส่วนที่โต้ตอบได้เป็น Client Component

- ราคาล่าสุด, % 24 ชม. และเวลาข้อมูลตามเวลาไทย
- แถบเตือนเมื่อ `isStale`
- ปุ่ม 24 ชม. / 7 วัน / ทั้งลีก
- กราฟเส้น `connectNulls={false}` และ tooltip แสดงราคากับจำนวน Divine ที่แลก เพื่อให้เห็นชั่วโมงที่ปริมาณน้อย
- ครบสถานะ loading, ไม่มีข้อมูล และเรียก API ไม่ได้
- 503 ที่มี `status: "loading"` แสดงเป็น loading ไม่ใช่ error และลองใหม่ตาม `Retry-After`
- ข้อความกำกับเรื่อง GGG ที่ท้ายหน้า (AC6)
- โหลดใหม่ทุก 5 นาที

## Config

| ตัวแปร | ค่า |
|---|---|
| `DATABASE_URL` | connection string จาก Neon (ความลับ) |
| `LEAGUE_NAME` | `Conquerors of Wraeclast` |
| `BACKFILL_START_ID` | `1797015600` (ลีกเริ่ม 11 ธ.ค. 2026 19:00 UTC) |
| `CONTACT_EMAIL` | ใส่ใน User-Agent |

ค่าจริงอยู่ใน `.env` ซึ่งอยู่ใน `.gitignore` ส่วน `.env.example` ไม่มีความลับ

- ตรวจ config ตอน server เริ่ม (`register()`) ไม่ใช่ตอน build: `npm run build` ต้องผ่านโดยไม่มีค่าลับ
- `.dockerignore` ต้องกัน `.env` เพราะ standalone output คัดลอกไฟล์ `.env` ไปด้วย ค่าจริงส่งเข้า container ตอนรัน

## การทดสอบ

- ใช้ Vitest โดยเทสต์ logic ใน `src/server/` และ route handlers โดยตรง
- Unit: parser, สูตรราคา, การเติมชั่วโมงที่ขาด, `change24hPct`, `isStale`
- Integration: การบันทึกซ้ำและตามเก็บ กับ PostgreSQL ใน container (`compose.test.yaml`)
- แยกคำสั่ง: `npm test` ไม่ต้องมี DB ส่วน `npm run test:db` ต้องเปิด container ก่อน และไม่ยอมรันถ้า host ของ DB ไม่ใช่เครื่องตัวเอง (กันการต่อ Neon โดยพลาด)
- เทสต์ห้ามเรียก GGG API จริงและห้ามใช้ Neon ให้ใช้ fixture ที่ตัดจาก response จริง

## รอตัดสินใจ

### D1: ดึงย้อนหลังแค่ไหนตอนเริ่มครั้งแรก (ตัดสินแล้ว 1 ม.ค. 2027: ตั้งแต่ลีกเริ่ม)

| ทางเลือก | ข้อดี | ข้อเสีย |
|---|---|---|
| **A. ตั้งแต่ลีกเริ่ม (เลือก)** | กราฟ "ทั้งลีก" ครบ และเก็บไว้ก่อน GGG อาจลบ | ครั้งแรกมีราว 500 request (ณ 1 ม.ค. 2027) ข้อมูลหลังแตก JSON ราว 1.9 GB |
| B. ย้อน 7 วัน | เร็วกว่าราวสามเท่า | กราฟทั้งลีกไม่ครบ |

### D2: เครื่องมือจัดการ DB (ตัดสินแล้ว 27 ธ.ค. 2026: Drizzle)

| ทางเลือก | ข้อดี | ข้อเสีย |
|---|---|---|
| **A. Drizzle (เลือก)** | เบา ใกล้ SQL, type ชัด, มี migration | อาจต้องเรียนรู้ใหม่ |
| B. TypeORM | ใช้กันแพร่หลาย | หนักเกินไปสำหรับตารางเดียว |
