# BlueArc Digital Store — สถาปัตยกรรมและแนวทางออกแบบ

## ผลิตภัณฑ์และระบบ
BlueArc เป็นร้านค้าดิจิทัลไทย ใช้ React 19 + Vite และ Express/tRPC เดิมใน project ที่ `/home/ubuntu/bluearc`; `/` เป็นหน้าร้านและ `/admin` เป็นหลังบ้าน ปัจจุบันพอร์ต Preview คือ 3000, Vercel API ใช้ `api/index.ts` rewrite และผู้ใช้เป็นผู้จัดการการ deploy เอง

หน้าตาเดิมเป็น Digital-commerce editorial แนว gaming-tech ใช้ midnight navy `#091529`, ขาว, ice blue `#EAF6FF` และ arc cyan `#33C9FF`; คง navigation rail ใน Admin, product cards และ motion feedback แต่ให้ข้อความ/สถานะจริงไม่ใช้ DEMO badge หรือข้อมูลจำลอง

## Data architecture
- Supabase project `uoqlgwdkuqfkkgaqfqqy` ใช้ schema แยก `bluearc`; schema นี้มี categories, products, orders, order_items และ wallet_ledger ที่ว่างก่อนงานนี้
- `SUPABASE_URL` เป็น public endpoint ที่ใช้ค่าเริ่มต้น `https://uoqlgwdkuqfkkgaqfqqy.supabase.co`; หากกำหนด override ฝั่ง server จะตรวจ HTTPS และ host ให้ตรงโปรเจกต์นี้ก่อนใช้ credentials เพื่อป้องกันเรียก project อื่น
- ตาราง BlueArc คงปิด direct Data API access; migration เพิ่มตาราง `customer_profiles`, `wallet_accounts`, `truemoney_topups`, `store_settings`, `media_assets` และ `admin_audit` พร้อม `SECURITY DEFINER` RPC ใน `public` ที่ชื่อขึ้นต้น `bluearc_` และอนุญาตเฉพาะ `service_role`
- Server ตรวจ Supabase Auth user token ผ่าน Auth API ก่อนเรียก RPC; ทุก RPC ที่รับ `user_id` ใช้ค่าจาก user ที่ server ยืนยันแล้ว ไม่เชื่อค่าจาก request body
- `bluearc.checkout` ล็อกสินค้า/บัญชี Wallet และทำ debit ledger, order insert, stock decrement ใน transaction เดียว ใช้ request idempotency key; fulfillment สถานะ processing จน Admin/provider เปลี่ยนเป็น completed
- TrueMoney Gift ทำงาน server-side: unique hash ของ gift link ป้องกันเครดิตซ้ำ; response success ที่ยืนยันแล้วเก็บจำนวนเงินเป็น pending credit record ก่อนเรียก RPC idempotent เพื่อ credit Wallet/ledger; หาก RPC ล้มเหลว retry เฉพาะ RPC ภายในได้; provider error แสดง sanitized `message`; timeout/unknown ไม่เรียกซ้ำและไม่ให้เครดิตจน Admin ตรวจ provider แล้ว reconcile พร้อม audit
- API Key ของ TrueMoney (`TRUEMONEY_GIFT_API_KEY`) กับ Supabase secret/service-role key เก็บใน protected WebDev/Vercel environment เท่านั้น; public/publishable key ใช้เฉพาะ Supabase Auth API, ไม่มี service key ใน bundle
- Supabase Storage bucket `bluearc-media` ใช้ภาพสาธารณะที่ครอปแล้วเท่านั้น; server route ที่ตรวจ Admin เป็นผู้รับไฟล์/บันทึก object; database เก็บ URL และ crop metadata
- Auth session ใช้ HttpOnly access/refresh cookies, CSRF double-submit token สำหรับ mutation; secure cookie สำหรับ HTTPS Preview/production และ local HTTP แยกตาม forwarded origin

## โครงสร้างส่วนที่เพิ่ม
- `server/bluearc/supabase.ts`: REST/Auth/RPC transport, cookie session และ user/Admin checks
- `server/bluearc/routes.ts`: `/api/bluearc/*` endpoints สำหรับ catalog, auth, wallet/top-up, checkout, Admin และ image upload
- `client/src/lib/bluearc-api.ts`: fetch wrapper + CSRF handling; client ไม่เชื่อม database โดยตรง
- `client/src/components/admin/ImageCropper.tsx`: canvas crop/move/zoom และ resize ตาม presets
- `supabase/migrations/`: additive functions/tables; local migration ต้อง match schema ที่ apply จริงใน Supabase
- `api/index.ts`: allowlist rewrite routes สำหรับ `/api/bluearc/*` โดยคง health, OAuth และ tRPC

## ขอบเขตที่ยังต้องมีผู้ให้บริการ
- มีเอกสารเฉพาะ TrueMoney Gift ตาม endpoint/body ที่เจ้าของให้มา; ห้ามสมมติ API อื่น
- ไม่มี provider เติมเกม, PromptPay/ชำระสินค้า หรือ digital-code inventory ให้ปิดตัวเลือกเหล่านั้นและไม่สร้างรายการสำเร็จปลอม
- มินิเกมคง animation ได้ แต่การให้เครดิต Wallet จริงต้องรอ RNG/ledger backend และนโยบายเครดิตที่ชัดเจน; ห้าม mint ยอดจาก browser state

## ความปลอดภัยและทดสอบ
- ไม่ query/แก้ตาราง `public` ของระบบอื่น และไม่ seed สินค้าตัวอย่าง
- Auth, user scope, Admin allowlist, CSRF, idempotency, database transaction, storage upload validation และ provider timeout เป็น server-owned
- การทดสอบ unit/integration ใช้ mocked provider และไม่สร้างธุรกรรมจริง; remote migration เป็น additive DDL เท่านั้น
- ตรวจ `pnpm check`, `pnpm test`, `pnpm build` และ HTTP route validation; no deploy/publish
