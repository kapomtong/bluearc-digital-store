# BlueArc Digital Store — สถาปัตยกรรมและแนวทางออกแบบ

## ผลิตภัณฑ์และระบบ
BlueArc เป็นร้านค้าดิจิทัลร้านเดียวสำหรับลูกค้าชาวไทย ใช้ React 19 + Vite ฝั่ง client และ Express/tRPC จาก starter template มีหน้าร้านที่ `/` และหน้า Admin ที่ `/admin` งานนี้ต่อยอด storefront/Admin เดิม ไม่มีการ clone branding หรือ artwork ของบริการอื่น

หน้าเว็บทำงานเป็น **browser-local DEMO** สำหรับรายการสินค้าและหมวดหมู่ ค่า odds ของมินิเกมสี่ชนิด และการปรับแก้จากหน้า Admin ใช้ `localStorage` (`bluearc-demo-store-v1`) ผ่าน `client/src/lib/demo-store.ts`; หน้า Admin และหน้าร้านอ่าน/เขียน state รูปภาพที่อัปโหลดจะถูกย่อเป็น WebP data URL ก่อนเก็บใน browser ผู้ใช้อุปกรณ์อื่นจะไม่เห็นข้อมูลชุดเดียวกัน

ไฟล์หลัก:
- `client/src/pages/Home.tsx`: storefront, cart, stock check, checkout flow, sample wallet และการอ่าน local demo catalog/settings
- `client/src/pages/Admin.tsx`: dashboard DEMO พร้อม section จัดการสินค้าและ odds
- `client/src/components/admin/ProductManager.tsx`: เพิ่ม/แก้ไข/ลบสินค้าและหมวดหมู่ กำหนดราคา ส่วนลด stock และภาพ
- `client/src/components/admin/MiniGameSettingsPanel.tsx`: ตั้งโอกาสและช่วงเครดิตรางวัลของมินิเกม ตรวจผลรวมเปอร์เซ็นต์ก่อนบันทึก
- `client/src/components/MiniGamesSection.tsx`: UI/animation ของวงล้อ เหรียญ หีบ 9 ใบ และเป่ายิ้งฉุบ
- `client/src/lib/game-odds.ts`: การสุ่มแบบ weighted และ state rule สำหรับผลหีบ พร้อม tests ใน `game-odds.test.ts`
- `client/src/components/OrderCheckoutModal.tsx`: checkout และการจัดส่ง DEMO; จำกัดความสูง dialog ตาม viewport และเลื่อนเนื้อหาภายใน
- `client/src/index.css`: visual system และ responsive styles สำหรับ storefront, Admin, checkout และมินิเกม
- `public/manus-routes.json`: manifest ของ route

## ฐานข้อมูลและความปลอดภัย
Supabase เป็นฐานข้อมูลเป้าหมายของระบบจริงและมี schema/migrations แยกสำหรับ BlueArc อยู่ใน `supabase/migrations/` แต่ **โค้ดหน้าเว็บใน milestone นี้ยังไม่มี runtime CRUD/auth ที่เชื่อม Supabase**; ห้ามอ้างว่าการแก้ Admin ถูกบันทึกลงฐานข้อมูล การจัดการสินค้าและ odds อยู่ใน browser-localStorage เท่านั้น

โปรเจกต์ Supabase ยังต้องมี authentication, server-side authorization, RLS ที่ตรวจสิทธิ์จริง, secret management, transaction/ledger และ audit log ก่อนใช้งาน customer, wallet หรือ order data ห้ามเปิดเผย service-role key ใน bundle ของ browser. TrueMoney Gift/อั่งเปา และผู้ให้บริการเติมเกมยังเป็น integration placeholders จนกว่าเจ้าของจะส่งเอกสารและ credentials ที่ถูกต้อง

ออเดอร์, wallet, ประวัติ, dashboard และโบนัสเป็นข้อมูล DEMO ไม่มีการรับ/ส่งเงินจริงหรือส่งคำสั่งไป provider. ห้ามเดา endpoint, credentials, fee, callback signature หรือ payload.

## แนวทางออกแบบ
- **แนวทาง:** Digital-commerce editorial ที่แทรกความสนุกแบบ gaming-tech อย่างพอดี
- **หลักการ:** ความชัดเจนก่อนลูกเล่น; ข้อมูลสินค้าอ่านเร็ว; DEMO ต้องแยกจากสถานะจริง; ปุ่มสำคัญกดง่ายบนมือถือ
- **สี:** Midnight navy สื่อความน่าเชื่อถือ; ขาวช่วยให้อ่านราคา; ice-blue/cyan สื่อการโต้ตอบโดยไม่บอกว่าชำระเงินจริง
- **เลย์เอาต์:** หน้าร้านมี hero และแถบสินค้าแบบ responsive; Admin ใช้ navigation rail และ canvas ที่แยกแต่ละส่วน; มือถือเรียงลำดับเนื้อหาเป็นแนวตั้ง
- **องค์ประกอบเด่น:** capsule DEMO สีน้ำเงิน, เส้น cyan บางรอบ panel และตรา BA แบบวงโคจร
- **ปฏิสัมพันธ์/แอนิเมชัน:** ปุ่มต้องมีผลทางสายตาและ feedback ชัด ใช้ transition สั้น; อนิเมชันเกมสร้างความลุ้นแต่ไม่เปลี่ยนข้อมูลเงินจริง และควรเคารพ reduced-motion
- **Typography:** system sans-serif สำหรับภาษาไทย หัวข้อหนา label อ่านง่าย ใช้ monospace เฉพาะรหัสตัวอย่าง
- **เสียงแบรนด์:** เป็นมิตร โปร่งใส กระชับ และไม่ยืนยันการจ่ายเงินจริง; ตัวอย่าง “เกมโปรด เติมได้ในไม่กี่คลิก” และ “ข้อมูลนี้บันทึกไว้ใน DEMO บนเบราว์เซอร์นี้”
- **แก่นแบรนด์:** ร้านดิจิทัลที่สั่งง่ายและบอกขอบเขตชัด; บุคลิกชัดเจน รวดเร็ว ไว้ใจได้
- **สีเอกลักษณ์:** Arc cyan `#33C9FF` คู่กับ midnight navy `#091529` และ ice blue `#EAF6FF`
