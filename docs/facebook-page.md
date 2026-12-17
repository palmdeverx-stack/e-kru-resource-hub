# โพสต์สินค้าจาก /dashboard/products ลงเพจ E-KRU

ตั้งค่าใน environment ของเซิร์ฟเวอร์ก่อน build และเริ่มระบบใหม่

- `NEXT_PUBLIC_MARKETPLACE_URL` ใช้ origin HTTPS ที่ Facebook เปิดดูสินค้าได้จริง
- `FACEBOOK_PAGE_ID` ใช้ Graph Page ID ของ E-KRU ตรวจชื่อและ ID ผ่าน GET /me?fields=id,name ด้วย Page Access Token ก่อนเปิดใช้ อย่าเดาจาก URL โปรไฟล์
- `FACEBOOK_PAGE_ACCESS_TOKEN` ใช้ Page Access Token ของเพจเดียวกันที่มี pages_manage_posts และ pages_read_engagement เก็บใน secret ของเซิร์ฟเวอร์เท่านั้น ห้ามใช้ NEXT_PUBLIC_ หรือบันทึกลง Git

ตรวจสิทธิ์กับ [Meta Page Feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/) และใช้บัญชีที่สร้างเนื้อหาในเพจได้

ปุ่มโพสต์ทันทีส่งข้อความภาษาไทย ราคา และลิงก์สินค้าไปยังเพจที่ตั้งค่าในเซิร์ฟเวอร์ทุกครั้งที่กดสำเร็จ ปุ่มดูเพจเปิดโปรไฟล์ E-KRU ตาม URL ที่ได้รับ หากหมดเวลารอ ให้ตรวจหน้าเพจก่อนลองใหม่ ระบบจำกัดการส่งต่อสินค้า 1 ครั้งใน 60 วินาที รวมครั้งที่ Meta ปฏิเสธ
