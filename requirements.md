# BlueArc Digital Store — ข้อกำหนดผลิตภัณฑ์

## เป้าหมายและหลักการ
BlueArc เป็นร้านค้าดิจิทัลภาษาไทยสำหรับขายแพ็กเกม บัตรเติมเงิน และสินค้าโค้ด ในธีมน้ำเงินเข้ม ขาว และฟ้าอ่อน มีหน้าร้านและ Admin ที่ใช้งานบนมือถือได้ ข้อมูลสินค้า คำสั่งซื้อ และ Wallet ต้องมาจาก Supabase จริง ไม่ใช้ข้อมูลตัวอย่างหรือ `localStorage` เป็นแหล่งข้อมูลธุรกิจ

ระบบต้องแสดงสถานะตามความจริง: ห้ามแสดงว่าชำระเงิน เติมเกม จัดส่งโค้ด หรือได้รับเครดิตสำเร็จ หาก backend/provider ยังไม่ยืนยัน ห้ามสร้างรหัสสินค้า ตัวเลขยอดเงิน รายการออเดอร์ สมาชิก หรือประวัติปลอม

## หน้าร้านและบัญชีลูกค้า
- แสดงเฉพาะหมวดหมู่และสินค้าที่มีอยู่จริงใน Supabase และเปิดใช้งานแล้ว; ฐานข้อมูลว่างให้แสดง empty state และชี้ไป Admin สำหรับเพิ่มสินค้า
- ลูกค้าสมัคร/เข้าสู่ระบบด้วย Supabase Auth; Wallet, ประวัติธุรกรรม และออเดอร์เป็นข้อมูลเฉพาะบัญชีที่ล็อกอิน
- ตะกร้าและ checkout ต้องอ่านราคาจากฐานข้อมูลซ้ำฝั่ง server ไม่เชื่อราคา/จำนวนจาก browser
- สั่งซื้อด้วย Wallet เท่านั้นจนกว่าจะมี provider การชำระสินค้าอื่น ระบบตัด Wallet, สร้างออเดอร์ และตัดสต็อกใน transaction เดียวกัน พร้อม idempotency; ออเดอร์ใหม่เป็นสถานะรอดำเนินการ ไม่ปลอมว่าจัดส่งสำเร็จ
- การจัดส่งเกม/โค้ดที่ไม่มี fulfillment API หรือ inventory code vault ให้ Admin ยืนยัน/จัดการเอง และหน้าเว็บต้องแจ้งสถานะตามจริง
- ช่องทาง PromptPay และ TrueMoney Wallet สำหรับชำระตรง ปิดไว้จนได้รับ API/ข้อกำหนดที่ตรวจสอบได้

## Wallet และ TrueMoney Gift API
- ต่อ `POST https://www.planariashop.com/api/truewallet.php` ด้วย body `{ "keyapi": API_KEY, "phone": ADMIN_CONFIGURED_PHONE, "gift_link": USER_GIFT_LINK }`
- API Key อยู่ใน protected server secret เท่านั้น ห้ามอยู่ใน source, Git, browser bundle, logs หรือ UI รวมถึง Admin
- เบอร์รับเงินตั้งค่าได้ใน Admin; API key ไม่แสดงและไม่มีปุ่มอ่านค่าคีย์
- ตรวจรูปแบบ/HTTPS ของ gift link, บันทึกความพยายามและ hash ที่ไม่ย้อนกลับ, ป้องกันการใช้ลิงก์และการส่ง request ซ้ำ
- เมื่อ API ตอบ `status: success` และ `amount` เป็นค่าบวกที่ถูกต้อง ให้เครดิต Wallet และเขียน ledger ใน transaction เดียวแบบ idempotent; เมื่อ `status: error` ให้แสดง `message` ที่ผ่านการ sanitize; timeout/ผลตอบกลับกำกวมต้องไม่ retry provider อัตโนมัติหรือเครดิตซ้ำ
- หาก provider ยืนยัน success แต่ DB ยังบันทึกยอดไม่ครบ ให้เก็บยอดที่ยืนยันแล้วและ retry เฉพาะ RPC ภายในแบบ idempotent; ผล `unknown` ต้องไม่แสดงเป็นเครดิตสำเร็จ และ Admin ต้องตรวจผลกับผู้ให้บริการก่อนบันทึกผลด้วยตนเอง พร้อม audit log
- ห้ามทดสอบกับ endpoint ที่อาจแลก/ใช้ซองจริงโดยไม่มีลิงก์ซองทดสอบที่ผู้ใช้ยืนยัน

## Admin และการอนุญาต
- `/admin` ต้องตรวจ Supabase Auth และ allowlist อีเมล Admin ฝั่ง server ทุก endpoint; ห้ามเชื่อ role จาก browser หรือเปิดทาง Admin สาธารณะ
- Admin จัดการสินค้า หมวดหมู่ ราคา ส่วนลด สต็อก รายละเอียด ภาพ และเปิด/ปิดการขายได้จริง
- Admin ตั้งค่าเบอร์ TrueMoney, แก้สถานะและหมายเหตุ fulfillment ของออเดอร์, ตรวจข้อมูล Wallet/top-up, สมาชิก BlueArc และประวัติการเปลี่ยนแปลงได้
- การลบหมวดหมู่ที่ยังมีสินค้าให้ป้องกันจนย้ายสินค้าก่อน; การลบสินค้าต้องรักษาประวัติออเดอร์เดิม
- API/database ใช้ schema `bluearc` แยกจากตารางแอปอื่นใน Supabase; ห้ามแก้หรือนำข้อมูลจากตาราง `public` ของแอปอื่นมาใช้

## ภาพและไฟล์
- ภาพแค็ตตาล็อกและภาพที่ผู้ใช้จะเห็นถูกจัดเก็บใน Supabase Storage bucket เฉพาะ BlueArc และเก็บ metadata/URL ใน schema `bluearc`; ไม่มี data URL ใน localStorage
- Image cropper ต้องให้เลือกไฟล์ เลื่อนตำแหน่ง และซูม/ปรับสเกล ก่อนบันทึกไฟล์ที่ resize ตามอัตราส่วนเป้าหมาย
- Presets: 1:1 (สินค้า/ป็อปอัป/โลโก้/โปรไฟล์/วิธีเติมเงิน), 164:45 (แบนเนอร์หมวดหมู่), 4:1 (สไลด์หน้าแรก), 16:9 (ประกาศ/พื้นหลัง Desktop), 1:2 (ประกาศด้านข้าง), 2:1 (ปุ่มช่วยเหลือ), 3:4 และ 9:16 (พื้นหลัง Tablet/Mobile)
- API รับอัปโหลดเฉพาะ Admin ที่ยืนยันตัวแล้ว และไม่ให้ไฟล์/URL ที่ยังไม่บันทึกกลายเป็นข้อมูลหน้าร้าน

## มินิเกมและการเติมเกม
- รักษา UI/แอนิเมชันได้ แต่ผลที่ให้เงินจริงใน Wallet ต้องมาจาก RNG ฝั่ง server, มี idempotency/ประวัติ/ข้อจำกัดที่กำหนดได้; ห้ามใช้ odds หรือผลสุ่มจาก browser แล้วเพิ่ม Wallet จริง
- ถ้ายังไม่มี backend RNG และนโยบายการให้เครดิต ให้ปิดการมอบเครดิตจริงและแสดงสถานะอย่างโปร่งใส
- การเติมเกมจริงต้องมี endpoint/credentials/provider fulfillment ที่ผู้ใช้จัดให้; จนกว่าจะมี ให้ปิดการส่งรายการและห้ามสร้าง order/หัก Wallet ราวกับเติมสำเร็จ

## ฐานข้อมูลและความปลอดภัย
- Supabase Auth ใช้สำหรับตัวตน; Supabase secret/service-role key ใช้เฉพาะ server และไม่ถูกส่งไป browser
- Schema/table BlueArc คง private; server เรียกเฉพาะ `SECURITY DEFINER` RPC ที่จำกัด `EXECUTE` ให้ `service_role` หลังตรวจ token/ผู้ใช้/Admin แล้ว
- Ledger เป็น append-only; ยอด Wallet อ่านจาก account/ledger ที่ server เปลี่ยนผ่าน RPC เท่านั้น
- ทำ input validation, CSRF protection สำหรับ cookie session, limit ขนาดไฟล์, timeout provider, idempotency และ sanitize error; ห้าม log gift link, API key, รหัสผ่าน, access/refresh token หรือ response ดิบ
- ไม่ seed catalog ตัวอย่างเข้า production DB

## ข้อกำหนดส่งมอบ
- คงธีม BlueArc เดิมและ responsive layout โดยเปลี่ยนปุ่ม/ข้อความให้สะท้อนสถานะจริง
- เพิ่ม migration แบบ additive ใน `supabase/migrations/` และไม่แตะตาราง `public` ของแอปอื่น
- ตรวจ typecheck, tests, build และ API behavior แบบไม่เรียก provider และไม่สร้างข้อมูลธุรกรรมจริง
- เตรียม Vercel/GitHub compatibility แต่ **ห้าม deploy/publish Vercel** เพราะเจ้าของร้านจัดการเอง
