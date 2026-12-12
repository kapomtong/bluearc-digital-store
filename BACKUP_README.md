# BlueArc Digital Store — ZIP สำรองโค้ดและข้อมูลฐานข้อมูลแอป

ไฟล์นี้อยู่ใน ZIP ที่ผู้ใช้ส่งให้ เมื่อเทียบกับ GitHub `main` ณ เวลานำเข้า (`6978485`) พบไฟล์ source ที่แก้ไข 3 รายการและไฟล์เพิ่ม 8 รายการ ดังนั้น ZIP นี้เป็น snapshot ที่มีการเปลี่ยนแปลงเพิ่มเติม ไม่ใช่ byte-for-byte export ของ commit ดังกล่าว

## สิ่งที่รวม
- source code และไฟล์ตั้งค่า/เอกสารของเว็บไซต์
- Supabase migrations สำหรับ schema `bluearc` (5 ตาราง) รวม RLS และการปิด API access ตามที่ตั้งใจไว้
- บันทึกสถานะข้อมูลของ BlueArc ณ เวลาสำรอง: ตาราง `product_categories`, `products`, `orders`, `order_items` และ `wallet_ledger` รายงาน 0 แถวทั้งหมด
- ไม่มีไฟล์ `.env`, รหัสผ่าน, API keys, service-role keys, `.git`, dependencies (`node_modules`) หรือ build output

## ขอบเขตฐานข้อมูลและข้อจำกัดสำคัญ
นี่คือ ZIP ของโปรเจกต์เว็บและฐานข้อมูลแอป BlueArc ไม่ใช่ physical/full-cluster backup ของ Supabase ทั้งโปรเจกต์ โครงสร้าง BlueArc มีอยู่ใน `supabase/migrations/`; ขณะสำรองยังไม่มีข้อมูลธุรกิจจริงใน 5 ตารางข้างต้น จึงไม่มีแถวข้อมูล BlueArc ให้ export

Supabase project เดียวกันยังมี schemas อื่น (`public`, `quiz`) และ schemas ที่ Supabase จัดการ (`auth`, `storage`, `realtime`, `vault` ฯลฯ) ซึ่งไม่ถูกรวม เพราะไม่ใช่ schema ของเว็บ BlueArc และอาจมีข้อมูล/credentials ของระบบหรือแอปอื่น การกู้คืนทั้ง Supabase instance ต้องใช้ native backup/restore หรือ `pg_dump` ด้วยสิทธิ์เจ้าของโปรเจกต์แยกต่างหาก; ZIP นี้เพียงอย่างเดียวไม่สามารถคืนค่าระบบ Supabase ทั้งหมดได้

## วิธีคืน schema ของ BlueArc
ใช้ Supabase CLI กับโปรเจกต์/ฐานข้อมูลปลายทางที่ถูกต้อง แล้ว apply migrations ใน `supabase/migrations/` ตามลำดับเวลา หลังตั้งค่า credentials ในเครื่องอย่างปลอดภัย (ห้ามใส่ secret ลงใน ZIP หรือ Git) โปรดตรวจ RLS/policies และการเชื่อมต่อ API ก่อนเปิด runtime
