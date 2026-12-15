# BlueArc Digital Store

ร้านค้าดิจิทัลภาษาไทย ใช้ React 19 + Vite, Express/tRPC และ Supabase Auth/Database/Storage สำหรับข้อมูล BlueArc ใน schema แยก `bluearc` หน้าร้านและหลังบ้านอ่านข้อมูลจริงจาก API; หากยังไม่มีข้อมูลจะแสดงสถานะว่าง ไม่แสดงรายการตัวอย่าง

## พัฒนาและตรวจสอบ

- `pnpm install --frozen-lockfile`: ติดตั้ง dependencies ตาม lockfile
- `pnpm dev`: development server (พอร์ตเริ่มต้น 3000)
- `pnpm check`, `pnpm test`, `pnpm build`: ตรวจ TypeScript, ทดสอบ และ build ทั้ง client/server
- คัดลอก `.env.example` เป็น `.env` สำหรับ local development แล้วกรอกค่าในเครื่องอย่างปลอดภัย ห้าม commit `.env`

## Supabase และ secrets

ตั้งค่าตัวแปรฝั่ง server ตาม `.env.example`: `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `BLUEARC_ADMIN_EMAIL` และ `TRUEMONEY_GIFT_API_KEY`; `SUPABASE_URL` เป็น endpoint สาธารณะของโปรเจกต์นี้และไม่ใช่ credential คีย์ secret/service role และ TrueMoney ต้องอยู่ฝั่ง server เท่านั้น ห้ามใช้ prefix `VITE_` กับ secrets

บัญชี Admin ต้องตรงกับ `BLUEARC_ADMIN_EMAIL` และยืนยันอีเมลใน Supabase Auth แล้ว ฐานข้อมูล BlueArc อยู่ใน schema `bluearc`; migrations ไม่แก้ตาราง `public` ของแอปอื่น ส่วน RPC ใน `public` ใช้ prefix `bluearc_` และจำกัดการเรียกให้ trusted server role

## TrueMoney และ fulfillment

การเติม Wallet ใช้ endpoint และ body ที่กำหนดไว้ใน server adapter เท่านั้น ระบบไม่ทดสอบ API กับซองจริงโดยอัตโนมัติ และจะเพิ่มเครดิตเมื่อ provider ยืนยันสำเร็จพร้อมบันทึก ledger เท่านั้น ผลกำกวมจะไม่ retry provider หรือแสดงเครดิตสำเร็จ

มินิเกมทำงานฝั่ง server (หัก Wallet หรือใช้สิทธิ์สุ่มฟรีแบบ atomic ผ่าน RPC และส่งมอบรางวัลจากคลังสต็อกอัตโนมัติเมื่อตั้งค่าไว้) การสั่งซื้อสินค้าดิจิทัลรองรับการส่งมอบโค้ดอัตโนมัติแบบ `FOR UPDATE SKIP LOCKED` และส่วนลดคำนวณราคาสุทธิก่อนหัก Wallet; หากเปิดใช้งานมินิเกมแบบคิดค่าใช้จ่ายจริง ผู้ดูแลร้านควรตรวจสอบข้อกำหนดทางกฎหมายที่เกี่ยวข้องในพื้นที่ก่อนเปิดให้บริการ

## Deploy บน Vercel

โปรเจกต์เตรียม `vercel.json` และ `api/index.ts` ให้ Vercel ได้ เจ้าของโปรเจกต์เป็นผู้ import repository, ตั้ง environment variables ใน Vercel Project Settings และ deploy เอง ห้ามใส่ secrets ใน Git หรือ bundle ฝั่ง client; งานนี้ไม่ได้ deploy หรือ publish เว็บไซต์

## ความปลอดภัยและการป้องกัน

- **Rate Limiting**: รองรับทั้ง Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) สำหรับ production แบบ serverless และ in-memory fallback
- **OTP & Email**: รหัส OTP ถูก hash ด้วย HMAC-SHA256 และไม่ส่งรหัสกลับใน API response (ต้องตั้งค่า `RESEND_API_KEY`)
- **AI Assistant Gate**: คำสั่งที่มีผลต่อยอดเงิน การลบข้อมูล หรือสิทธิ์ผู้ใช้ต้องผ่านการกดยืนยันจากแอดมินบนหน้าจอก่อนดำเนินการจริง
