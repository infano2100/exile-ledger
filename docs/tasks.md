# Exile Ledger: Tasks

หนึ่ง task = หนึ่ง branch = หนึ่ง PR ทำตามลำดับ และหยุดให้รีวิวหลังจบแต่ละ task

## [x] Task 1: พิสูจน์ข้อมูลจริง

สคริปต์ `scripts/probe.mjs` ใช้ Node อย่างเดียว ไม่มี dependency

- ดึง 1 ชั่วโมงของลีกปัจจุบัน แล้วพิมพ์ชื่อลีกทั้งหมด, แถว Divine/Exalted, ราคาที่คำนวณได้, ขนาด response และ header `X-Rate-Limit-*`
- เทียบราคากับในเกมหรือ poe.ninja ว่าใกล้เคียงกัน
- ตรวจว่า id คือเวลาเริ่มของชั่วโมง
- ตัด response จริงเป็น fixture ขนาดเล็ก มี Greater Exalted, ลีกอื่น และแถวที่ต้องการ

**เสร็จเมื่อ:** หัวข้อ "ยังไม่ยืนยัน" ใน `design.md` มีคำตอบ ถ้าไม่ตรงกับ design ให้หยุดและแก้ design ก่อน

## [x] Task 2: โครงโปรเจกต์

- Next.js (App Router) แอปเดียว, TypeScript strict, ESLint, Vitest
- `.gitignore`, `.env.example`, ตรวจ config ตอน server เริ่ม
- `GET /api/health`

**เสร็จเมื่อ:** คำสั่งทุกตัวใน `CLAUDE.md` รันผ่าน, `build` ผ่านโดยไม่มีค่าลับ และ `dev` กับ `start` ฟังเฉพาะ `127.0.0.1`

## [x] Task 3: ตัวเรียก API และ parser

- client พร้อม User-Agent, timeout, retry และ `Retry-After`
- ตรวจ response ด้วย Zod แล้วแปลงเป็น volume ของ Divine และ Exalted

**เสร็จเมื่อ:** มีเทสต์ครบ: เจอแถว, ไม่เจอแถว, สลับลำดับคู่, ไม่ปน Greater Exalted, ไม่ปนลีกอื่น, 429, 5xx, JSON ผิดรูปแบบ

## [x] Task 4: Database

- schema, migration และ repository (upsert, หาชั่วโมงล่าสุด, โหลดทั้งลีก)

**เสร็จเมื่อ:** บันทึกชั่วโมงเดิมสองครั้งแล้วมีแถวเดียว (AC1) โดยทดสอบกับ PostgreSQL ใน container

## [x] Task 5: ดึงข้อมูลและตามเก็บ

- ลำดับงานตาม `design.md`, ตั้งเวลาผ่าน `instrumentation.ts`, กันรอบซ้อน, cache ใน `globalThis`

**เสร็จเมื่อ:** มีเทสต์ AC2 และ AC4 รวมถึงกรณีเขียน DB ไม่สำเร็จแล้ว cache ไม่เปลี่ยน และรอบถัดไปดึงชั่วโมงเดิมใหม่, มีเทสต์ว่าโหลด cache ไม่สำเร็จแล้วยังเป็น `loading` และลองใหม่ และตรวจบน production build แล้วว่าตัวตั้งเวลาเริ่มครั้งเดียว

## [ ] Task 6: Price API

- route handlers `summary` และ `history` อ่านจาก cache

**เสร็จเมื่อ:** มีเทสต์ช่องว่าง (AC3), `isStale` ที่ขอบ 3 ชม. (AC5), ไม่มีข้อมูล, cache ยังโหลดไม่เสร็จ (503) และ `range` ผิด และตรวจบน production build แล้วว่า route เห็น cache ที่งานดึงข้อมูลอัปเดต

## [ ] Task 7: หน้าเว็บ

**เสร็จเมื่อ:** AC3, AC5, AC6 เห็นได้บนหน้าจอ และครบทุกสถานะตาม `design.md`

## [ ] Task 8: Docker Compose

- service `app` เดียว (standalone output), `.dockerignore`, health check ที่ไม่แตะ DB, เปิดเฉพาะ `127.0.0.1`

**เสร็จเมื่อ:** clone ใหม่ ใส่ `.env` แล้ว `docker compose up` ใช้งานได้ ปิด 2 ชม. แล้วเปิดใหม่ข้อมูลกลับมาครบ

## [ ] Task 9: CI

- lint, typecheck, test และ build ทุก PR โดยไม่ใช้ secret

**เสร็จเมื่อ:** PR ที่เทสต์พังถูกกันไม่ให้ merge

## บันทึกสำหรับ Retro

หลังจบแต่ละ task จดสั้นๆ: เวลาที่ใช้, จำนวนรอบที่ต้องแก้, สิ่งที่ spec หรือ design ตกหล่น

- **Task 1** (26 ธ.ค. 2026): เวลาที่ใช้ไม่ได้จับ, แก้สคริปต์ 1 รอบ, design ตกหล่นว่าปลายข้อมูลตอบ HTTP 404 (ไม่ใช่แค่ `next_change_id` เท่าเดิม)
- **Task 2** (26 ธ.ค. 2026): เวลาที่ใช้ไม่ได้จับ, ปรับ 2 รอบ (ลดเป็น ESLint 9 และปิดการสร้าง `AGENTS.md`), design ตกหล่นว่า `next dev` สร้างไฟล์ใน repo เอง และ TypeScript 7 ยังใช้กับเครื่องมือ lint ไม่ได้
- **Task 3** (27 ธ.ค. 2026): เวลาที่ใช้ไม่ได้จับ, เทสต์ผ่านตั้งแต่รอบแรก, design ตกหล่นเรื่อง `X-Rate-Limit-*`, timeout และจำนวนครั้งที่ลอง 429 (แก้ก่อนเขียนโค้ด)
- **Task 4** (31 ธ.ค. 2026): เวลาที่ใช้ไม่ได้จับ, เทสต์ DB ผ่านตั้งแต่รอบแรก, design ตกหล่นว่าเครื่องต้องมี Docker ก่อน (ติดตั้งระหว่าง task) และยังไม่ได้บอกวิธีรัน migration กับแยกคำสั่งเทสต์ DB
- **Task 5** (1 ม.ค. 2027): เวลาที่ใช้ไม่ได้จับ, เทสต์ผ่านตั้งแต่รอบแรก, design ตกหล่นว่าต้องรอ cache ก่อนเริ่มดึง และชั่วโมงที่ GGG ไม่มีข้อมูลต้องไม่บันทึกเป็น 0 (แก้ก่อนเขียนโค้ด)
