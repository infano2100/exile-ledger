# Exile Ledger

เว็บส่วนตัวติดตามราคา Divine/Exalted ใน Path of Exile 2 เป็นโปรเจกต์ฝึก AI-SDLC ด้วย

## อ่านก่อนเริ่มงาน

- `docs/spec.md`: ทำอะไร และ acceptance criteria (AC1-AC6)
- `docs/design.md`: schema, API และเหตุผล
- `docs/tasks.md`: ลำดับงาน

## วิธีทำงาน

1. ทำทีละ task ตามลำดับ และไม่ทำเกินขอบเขตของ task
2. เสนอแผนและรออนุมัติก่อนเขียนโค้ด
3. เขียนเทสต์คู่กับโค้ด รัน lint, typecheck และ test ให้ผ่านก่อนบอกว่าเสร็จ
4. ถ้าความจริงไม่ตรงกับ spec หรือ design ให้หยุด บอกผู้ใช้ และแก้เอกสารก่อนแก้โค้ด
5. จบ task แล้วติ๊กใน `docs/tasks.md` และหยุดให้รีวิว ผู้ใช้เป็นคน merge
6. ห้าม push ตรงเข้า `main` ทุกกรณี ทุกการเปลี่ยนแปลง (โค้ดและเอกสาร) ต้องอยู่บน branch แยก และเปิด pull request ให้ผู้ใช้รีวิว

ตอบเป็นภาษาไทย ส่วนโค้ด, ชื่อตัวแปร และ commit message ใช้ภาษาอังกฤษ

## คำสั่ง

ใช้ได้หลังจบ Task 2

    npm run dev
    npm run lint
    npm run typecheck
    npm test
    npm run build

ใช้ได้หลังจบ Task 4 (ต้องเปิด Docker Desktop)

    npm run test:db:up    # เปิด PostgreSQL สำหรับเทสต์
    npm run test:db
    npm run test:db:down
    npm run db:migrate    # เขียนลง DB ใน .env ให้ผู้ใช้เป็นคนรัน

## กฎที่ห้ามพลาด

- เทียบ item ID และชื่อลีกแบบตรงตัวเท่านั้น (`CurrencyAddModToRare2` เป็นคนละชิ้นกับ Exalted Orb)
- ราคา = Exalted volume ÷ Divine volume ถ้าตัวใดเป็น 0 ราคาเป็น `null` ห้ามเป็น 0
- เก็บเวลาเป็น UTC แปลงเป็นเวลาไทยเฉพาะตอนแสดงผล
- endpoint และ health check ห้าม query DB ให้อ่านจาก cache (โควตา Neon)
- ทำตาม `Retry-After` และเว้นอย่างน้อย 2 วินาทีต่อ request ไปยัง GGG
- เทสต์ห้ามเรียก GGG API หรือ Neon จริง
- ห้ามอ่าน แสดง หรือ commit ค่าใน `.env`
- ห้ามแตะตัวเกม ไฟล์เกม หรือ endpoint ที่ไม่อยู่ในเอกสารของ GGG
