# BlueArc: รัน migration ใน Supabase Dashboard

ไฟล์ `bluearc-item2-dashboard.sql` เป็น migration สำหรับข้อ 2 โดยสร้างตารางแยกสำหรับโค้ดโปรโมชั่น ประวัติการใช้โค้ด สต็อกดิจิทัล และ free spins จากนั้นคัดลอกข้อมูลเดิมจาก `bluearc.store_settings.media_assets` ไปยังตารางใหม่

## วิธีรัน

1. เปิด Supabase Dashboard ของโปรเจกต์ `uoqlgwdkuqfkkgaqfqqy`
2. ไปที่ **SQL Editor** แล้วสร้าง query ใหม่
3. เปิดไฟล์ SQL นี้ คัดลอกทั้งหมดไปวางใน SQL Editor แล้วกด **Run** ครั้งเดียว
4. รอให้คำสั่งจบโดยไม่มี error หากมี error ให้หยุดและส่งข้อความ error มา อย่ารันซ้ำแบบแก้บางส่วนเอง

Migration นี้เก็บ JSON เดิมไว้ใน `store_settings.media_assets` เพื่อ fallback/rollback และทำงานใน transaction เดียว (`BEGIN`/`COMMIT`) ถ้าเกิด error ระหว่างทางควร rollback อัตโนมัติ

## ตรวจสอบหลังรัน

รันคำสั่งต่อไปนี้แยกอีก query:

```sql
select table_name
from information_schema.tables
where table_schema = 'bluearc'
  and table_name in ('promo_codes','promo_redemptions','stock_items','free_spins')
order by table_name;
```

ควรได้ 4 ตาราง จากนั้นตรวจว่าข้อมูลถูกคัดลอก:

```sql
select
  (select count(*) from bluearc.promo_codes) as promo_codes,
  (select count(*) from bluearc.promo_redemptions) as promo_redemptions,
  (select count(*) from bluearc.stock_items) as stock_items,
  (select count(*) from bluearc.free_spins) as free_spins;
```

ตรวจว่า RPC หลักมีอยู่และสิทธิ์ถูกจำกัด:

```sql
select n.nspname as schema_name, p.proname, pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('bluearc_admin_get_settings','bluearc_admin_save_settings')
order by p.proname;

select grantee, routine_name, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in ('bluearc_admin_get_settings','bluearc_admin_save_settings');
```

## เชื่อมต่อจากเครื่องภายนอก (ทางเลือก)

ถ้าต้องการใช้ CLI แทน Dashboard ให้ติดตั้ง Supabase CLI แล้วใช้ **Database password** หรือ access token ของโปรเจกต์ ห้ามใส่ `service_role` key ลงใน Git หรือไฟล์ที่แชร์:

```bash
supabase link --project-ref uoqlgwdkuqfkkgaqfqqy
supabase db push
```

สำหรับงานนี้แนะนำให้ใช้ Dashboard SQL Editor เพราะ connector ของ Supabase ในเซสชันนี้กำลังรีเฟรช token ไม่สำเร็จ และไฟล์ SQL นี้ถูกเตรียมให้รันเองได้โดยไม่ต้องเปิดเผย credential

หลังรันสำเร็จ ให้ตั้งค่า Vercel Environment Variable:

```text
BLUEARC_ADMIN_EMAIL=kapomtong121@gmail.com
```

แล้ว deploy และทดสอบ login, แลกโค้ด, เติมเงิน และมินิเกมอย่างน้อยอย่างละหนึ่งครั้ง
