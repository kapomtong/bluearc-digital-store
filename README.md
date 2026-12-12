# BlueArc Digital Store

ร้านค้าดิจิทัล BlueArc ภาษาไทย ต้นแบบ React 19 + Vite พร้อม Express/tRPC API สำหรับการพัฒนาต่อ

## พัฒนาและตรวจสอบ

- `pnpm install --frozen-lockfile`: ติดตั้ง dependencies ตาม lockfile
- `pnpm dev`: development server; ใช้ `PORT` (ค่าเริ่มต้น 3000)
- `pnpm build` / `pnpm start`: build และรัน Express server สำหรับ production แบบปกติ
- `pnpm build:static`: build เฉพาะ frontend ไปที่ `dist/public`
- `pnpm check` / `pnpm test`: ตรวจ TypeScript และ tests

## Deploy บน Vercel

1. Import repository `kapomtong/bluearc-digital-store` ใน Vercel โดยใช้ repository root เป็น Root Directory
2. ปล่อยให้ Vercel ใช้ `vercel.json`: ติดตั้งด้วย `pnpm install --frozen-lockfile`, build ด้วย `pnpm build:static`, และเผยแพร่ `dist/public`
3. `api/index.ts` เป็น Node.js Function กลางสำหรับ `/api/*`; rewrites ใน `vercel.json` ส่ง API มาที่ function และส่ง route ของ SPA เช่น `/admin` กลับ `index.html`
4. เพิ่ม environment variables ใน Vercel Project Settings เท่านั้น ห้าม commit `.env` หรือใส่ค่าลับไว้ในตัวแปร `VITE_*`

### ข้อกำหนดและสถานะ integration

- หน้าเว็บและ checkout/เติมเงิน/มินิเกมเป็น DEMO; ไม่มีการชำระเงินจริงหรือเรียกผู้ให้บริการ
- runtime login ที่มีอยู่ใช้ Manus OAuth และตารางผู้ใช้ MySQL ของ starter ไม่ใช่ Supabase; หากต้องการเปิด login ให้ตั้งค่าที่เกี่ยวข้องอย่างปลอดภัยใน Vercel (`MANUS_PROJECT_ID`, `MANUS_OAUTH_PORTAL_URL`, `MANUS_OAUTH_API_URL`, `MANUS_JWT_SECRET` และ `DATABASE_URL` สำหรับ MySQL) รวมถึง `OWNER_OPEN_ID` หากต้องการกำหนดผู้ดูแล
- migrations ของ Supabase ใน `supabase/migrations/` เป็น schema เตรียมไว้และปิด API access ตามเจตนา; ยังไม่มี runtime CRUD ของร้านค้าที่เชื่อม Supabase จึงอย่าตั้ง `DATABASE_URL` เป็น Supabase PostgreSQL URL
- `MANUS_API_KEY` เป็น server-only secret; ตั้งเฉพาะเมื่อเปิดใช้ฟังก์ชันที่ต้องใช้ และห้ามใส่ใน frontend

ดูรายละเอียดการตั้งค่าและขอบเขตข้อมูลได้ที่ `INTEGRATION_GUIDE.md` และ `BACKUP_README.md`.
