# BlueArc integration guide

BlueArc ใช้ Supabase Auth และ API ฝั่งเซิร์ฟเวอร์สำหรับข้อมูลร้านใน schema `bluearc` เท่านั้น สินค้า/หมวดหมู่/Wallet/คำสั่งซื้อ/สมาชิกอ่านจากข้อมูลจริง ไม่มีข้อมูล DEMO หรือ seed สินค้าตัวอย่าง เมื่อฐานข้อมูลว่างหน้าร้านจะแสดง empty state

## Supabase และสิทธิ์ Admin

- Supabase project ref คือ `uoqlgwdkuqfkkgaqfqqy`; URL สาธารณะของโปรเจกต์ถูกกำหนดเป็นค่าเริ่มต้นใน server และตรวจ host ซ้ำหากมี `SUPABASE_URL` override
- ตั้ง `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` และ `BLUEARC_ADMIN_EMAIL` ใน protected server environment; public/publishable key ใช้ Auth ส่วน secret/service key เรียกเฉพาะ server-side RPC/Storage
- Admin ต้องมีอีเมลตรงกับ `BLUEARC_ADMIN_EMAIL` และ Supabase ต้องยืนยันอีเมลแล้ว การอนุญาตตรวจทั้งใน UI และทุก Admin endpoint ฝั่ง server
- ตารางธุรกิจและ RLS อยู่ใน schema `bluearc`; migration ไม่แก้ตาราง `public` ของแอปอื่น ฟังก์ชัน RPC ใน `public` ใช้ prefix `bluearc_` และ grant `EXECUTE` เฉพาะ `service_role`
- ใช้ migration ใน `supabase/migrations/` ตามลำดับเวลาเฉพาะโปรเจกต์ BlueArc ตรวจ migration history และ schema เป้าหมายก่อน apply ทุกครั้ง

## เติม Wallet ผ่าน TrueMoney Gift

Server ใช้ `POST https://www.planariashop.com/api/truewallet.php` พร้อม `keyapi`, เบอร์รับเงินที่ตั้งใน Admin และลิงก์ gift ของลูกค้า API key อยู่ใน `TRUEMONEY_GIFT_API_KEY` ฝั่ง server เท่านั้น ไม่อยู่ใน UI, browser bundle, Git หรือ log

ห้ามทดสอบ endpoint กับลิงก์ที่อาจใช้เงินจริง เว้นแต่เจ้าของยืนยันลิงก์ทดสอบไว้โดยชัดเจน การเพิ่มเครดิตและ ledger เกิดเมื่อ backend บันทึกผล `success` และยอดเงินที่ provider ยืนยันแล้วเท่านั้น ถ้าผลกำกวมจะไม่ส่งซองซ้ำอัตโนมัติหรือแสดงเครดิตสำเร็จ Admin ต้องตรวจประวัติ provider ก่อน reconcile

## สินค้า การส่งมอบ และมินิเกม

Checkout ตรวจราคา/สต็อกจากฐานข้อมูลและตัด Wallet, สร้าง order, ปรับสต็อกใน transaction เดียว พร้อม idempotency key; order ยังเป็น `processing` จนผู้ดูแลยืนยัน fulfillment การเติมเกมอัตโนมัติปิดไว้จนมี provider/API จริง มินิเกมเป็น local-only ไม่เพิ่มหรือตัด Wallet

คลังภาพใช้ Supabase Storage bucket `bluearc-media`; ต้องอัปโหลดผ่าน Admin ที่ผ่านการยืนยันตัวตน ภาพจะถูกครอปและ resize ตาม preset ก่อนบันทึก metadata ใน schema `bluearc`

## ตั้งค่าบน Vercel

กำหนด `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `BLUEARC_ADMIN_EMAIL` และ `TRUEMONEY_GIFT_API_KEY` ใน Vercel Project Settings สำหรับ Production/Preview ที่ต้องการใช้งาน; ตั้ง `SUPABASE_URL` ได้หากต้องการ override แต่ต้องเป็น endpoint ของ project ref นี้ ห้ามใส่ secret ใน `VITE_*` หรือ commit ลง Git โปรเจกต์รองรับ Vercel ผ่าน `vercel.json` และ `api/index.ts`; เจ้าของโปรเจกต์เป็นผู้ deploy เอง

## ตรวจสอบก่อนเปิดร้าน

- `pnpm check`, `pnpm test`, `pnpm build`
- ตรวจ auth/allowlist, catalog, RLS/grants, idempotency, storage และสถานะ response โดยไม่สร้าง order/top-up จริง
- ทดสอบ TrueMoney เฉพาะเมื่อได้รับลิงก์ทดสอบที่เจ้าของยืนยัน ห้ามลองกับซองจริงโดยปริยาย
