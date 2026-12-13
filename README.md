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

การเติมเกมอัตโนมัติยังปิดอยู่เพราะยังไม่มี provider; มินิเกมเป็นความบันเทิง local-only และไม่เปลี่ยนยอด Wallet การส่งมอบสินค้าดิจิทัลต้องได้รับการยืนยันโดยผู้ดูแล จึงไม่แสดงว่าจัดส่งสำเร็จจาก browser

## Deploy บน Vercel

โปรเจกต์เตรียม `vercel.json` และ `api/index.ts` ให้ Vercel ได้ เจ้าของโปรเจกต์เป็นผู้ import repository, ตั้ง environment variables ใน Vercel Project Settings และ deploy เอง ห้ามใส่ secrets ใน Git หรือ bundle ฝั่ง client; งานนี้ไม่ได้ deploy หรือ publish เว็บไซต์
