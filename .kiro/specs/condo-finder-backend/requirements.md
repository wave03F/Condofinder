# Requirements Document

## Introduction

เอกสารฉบับนี้กำหนดข้อกำหนดสำหรับระบบหลังบ้านค้นหาคอนโดระดับพอร์ตโฟลิโอ/เดโม ระบบรองรับบัญชีผู้ใช้ ตัวแทน และผู้ดูแลระบบ การค้นหาแบบมีโครงสร้างและข้อความที่ผู้ใช้กรอกเอง การค้นหาเชิงพื้นที่ด้วย PostgreSQL และ PostGIS การจัดการประกาศ รูปภาพ รายการโปรด รายการเปรียบเทียบ แชตแบบเรียลไทม์ และงานดูแลระบบ โดยพัฒนาด้วย NestJS และ TypeScript ใช้ Prisma สำหรับการเข้าถึงข้อมูลทั่วไป และใช้ raw SQL เฉพาะคำค้นเชิงพื้นที่

เวอร์ชันนี้ไม่มีความสามารถ AI, LLM, การแนะนำอสังหาริมทรัพย์เฉพาะบุคคล หรือการแปลงภาษาธรรมชาติเป็นเงื่อนไขค้นหา ระบบมุ่งใช้งานในโควตาบริการแบบไม่มีค่าใช้จ่ายสำหรับเดโม ไม่ใช่ระบบ production เชิงพาณิชย์ที่มี SLA

## Glossary

- **Condo_Finder_Backend**: ระบบหลังบ้านทั้งหมดที่ให้ REST API, WebSocket API, งานประมวลผล และการเข้าถึงข้อมูลสำหรับฟีเจอร์นี้
- **MVP**: ขอบเขตผลิตภัณฑ์ขั้นต่ำที่เอกสารฉบับนี้กำหนดสำหรับการสาธิต
- **NestJS**: เฟรมเวิร์กฝั่งเซิร์ฟเวอร์บน Node.js สำหรับโครงสร้าง Condo_Finder_Backend
- **TypeScript**: ภาษาที่เพิ่มระบบชนิดข้อมูลให้ JavaScript และใช้พัฒนา Condo_Finder_Backend
- **PostgreSQL**: ระบบฐานข้อมูลเชิงสัมพันธ์หลักของ Condo_Finder_Backend
- **ORM**: ชั้นซอฟต์แวร์ที่แปลงการดำเนินการกับออบเจ็กต์เป็นการดำเนินการกับฐานข้อมูล
- **JWT**: รูปแบบโทเคนที่ลงลายมือชื่อและมีเวลาหมดอายุสำหรับส่ง claims การยืนยันตัวตน
- **WGS84**: ระบบอ้างอิงพิกัดโลกที่ใช้ละติจูดและลองจิจูด
- **GiST**: ชนิดโครงสร้างดัชนีของ PostgreSQL ที่รองรับข้อมูลเชิงพื้นที่
- **CORS**: นโยบาย browser ที่ควบคุม origin ซึ่งเรียก REST_API ได้
- **HTTPS**: HTTP ที่เข้ารหัสระหว่าง Client กับ Condo_Finder_Backend
- **WSS**: WebSocket ที่เข้ารหัสระหว่าง Client กับ Condo_Finder_Backend
- **SLA**: ข้อตกลงระดับการให้บริการที่กำหนดเป้าหมายความพร้อมใช้งานหรือประสิทธิภาพ
- **Cold_Start**: ช่วงเวลาตั้งแต่แพลตฟอร์มเริ่ม process ที่พักอยู่จน Condo_Finder_Backend พร้อมรับคำขอ
- **AI**: ซอฟต์แวร์ปัญญาประดิษฐ์ที่อนุมานหรือสร้างผลลัพธ์จากแบบจำลอง
- **LLM**: แบบจำลองภาษาขนาดใหญ่ที่ตีความหรือสร้างภาษาธรรมชาติ
- **Normalization**: กฎแปลงค่าข้อมูลต่างช่วงให้อยู่ในช่วงคะแนนเดียวกัน
- **IP_Address**: หมายเลขเครือข่ายของ Client ที่ใช้บังคับ Rate_Limit และตรวจสอบความปลอดภัย
- **Client**: โปรแกรมส่วนหน้าหรือโปรแกรมทดสอบที่เรียกใช้ Condo_Finder_Backend
- **User**: บัญชีบทบาท `user` ที่ค้นหา บันทึกรายการ เปรียบเทียบ และสนทนากับ Agent
- **Agent**: บัญชีบทบาท `agent` ที่สร้างและจัดการ Property_Listing ของ Agent
- **Admin**: บัญชีบทบาท `admin` ที่ดูแลบัญชี ประกาศ การกลั่นกรอง และสถิติ
- **Role**: ค่าการอนุญาตหนึ่งค่าในชุด `user`, `agent`, หรือ `admin`
- **Property_Listing**: ระเบียนประกาศคอนโดซึ่งมีเจ้าของประกาศ รายละเอียด ราคา ห้อง สิ่งอำนวยความสะดวก ตำแหน่ง รูปภาพ และสถานะการกลั่นกรอง
- **Listing_Status**: สถานะหนึ่งค่าในชุด `draft`, `pending_review`, `approved`, `rejected`, หรือ `archived`
- **Amenity**: สิ่งอำนวยความสะดวกที่เลือกจากรายการค่ามาตรฐานของระบบ
- **Transit_Station**: สถานี BTS หรือ MRT ที่มีชื่อ สาย ประเภท และพิกัด
- **Structured_Search**: การค้นหาที่รับช่องค้นหาและตัวกรองที่กำหนดไว้ล่วงหน้าโดยไม่ตีความภาษาธรรมชาติ
- **Manual_Text_Search**: การค้นหาคำที่ผู้ใช้กรอกกับฟิลด์ข้อความที่กำหนด ได้แก่ ชื่อประกาศ ชื่อโครงการ เขต แขวง และคำอธิบาย
- **Spatial_Query**: คำค้นที่คำนวณความสัมพันธ์ ระยะทาง รัศมี ขอบเขตแผนที่ หรือสถานีใกล้ที่สุดจากข้อมูลพิกัด
- **Radius_Search**: Spatial_Query ที่เลือก Property_Listing ภายในระยะทางจากจุดศูนย์กลาง
- **Nearest_Transit_Search**: Spatial_Query ที่เรียงหรือกรอง Property_Listing ตามระยะทางถึง Transit_Station ที่ใกล้ที่สุด
- **Map_Bounds**: กรอบพิกัดรูปสี่เหลี่ยมที่กำหนดด้วยละติจูดต่ำสุด ลองจิจูดต่ำสุด ละติจูดสูงสุด และลองจิจูดสูงสุด
- **Map_Data**: ชุดข้อมูลย่อของ Property_Listing สำหรับแสดงหมุดหรือกลุ่มหมุดภายใน Map_Bounds
- **PostGIS**: ส่วนขยาย PostgreSQL สำหรับจัดเก็บ ทำดัชนี และค้นข้อมูลเชิงพื้นที่
- **Spatial_Index**: ดัชนีฐานข้อมูลชนิด GiST สำหรับคอลัมน์ตำแหน่งเชิงพื้นที่
- **Prisma**: เครื่องมือ ORM ที่ Condo_Finder_Backend ใช้กับการเข้าถึงข้อมูลที่ไม่ใช่ Spatial_Query
- **Raw_Spatial_SQL**: คำสั่ง SQL ที่กำหนดพารามิเตอร์แยกจากข้อความคำสั่งและใช้เฉพาะ Spatial_Query
- **Access_Token**: JWT อายุสั้นสำหรับยืนยันตัวตนในการเรียก API และเชื่อมต่อ WebSocket
- **Refresh_Token**: โทเคนแบบหมุนเวียนสำหรับขอ Access_Token ชุดใหม่
- **Token_Family**: ลำดับ Refresh_Token ที่เกิดจากการเข้าสู่ระบบครั้งเดียวกัน
- **Google_OAuth**: กระบวนการยืนยันตัวตนผ่าน Google โดยใช้ข้อมูลอีเมลที่ Google ระบุว่ายืนยันแล้ว
- **Local_Account**: บัญชีที่เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน
- **Linked_Identity**: ความสัมพันธ์ระหว่างบัญชี Condo_Finder_Backend กับตัวตน Google_OAuth
- **Favorite**: ความสัมพันธ์ถาวรระหว่าง User กับ Property_Listing ที่ User บันทึกไว้
- **Comparison_List**: รายการถาวรของ Property_Listing สำหรับเปรียบเทียบ โดยมีเจ้าของเป็น User
- **Value_Score**: คะแนนเชิงกำหนดตายตัวช่วง 0 ถึง 100 ที่คำนวณจากสูตรและน้ำหนักที่ประกาศไว้ โดยไม่มี AI
- **Conversation**: ช่องสนทนาระหว่าง User หนึ่งบัญชีกับ Agent หนึ่งบัญชี ซึ่งอาจอ้างอิง Property_Listing
- **Chat_Message**: ข้อความตัวอักษรที่บันทึกถาวรภายใน Conversation
- **Search_Log**: ระเบียนเหตุการณ์ค้นหาที่เก็บตัวกรอง คำค้นแบบจำกัด ผลลัพธ์รวม เวลา และตัวระบุผู้ใช้แบบลดการระบุตัวตน
- **Cursor**: ตัวชี้ตำแหน่งแบบทึบที่ใช้เรียกหน้าถัดไปโดยมีลำดับคงที่
- **Rate_Limit**: จำนวนคำขอหรือเหตุการณ์สูงสุดที่อนุญาตในช่วงเวลาที่กำหนด
- **Cloudflare_R2**: ที่เก็บออบเจ็กต์สำหรับไฟล์รูป Property_Listing
- **Presigned_URL**: URL อายุจำกัดสำหรับอัปโหลดหรืออ่านออบเจ็กต์โดยไม่เปิดเผยข้อมูลรับรอง Cloudflare_R2
- **Personally_Identifiable_Information (PII)**: ข้อมูลที่ใช้ระบุบุคคล เช่น อีเมล ชื่อบัญชี และตัวระบุ OAuth
- **Operational_Log**: บันทึกเหตุการณ์การทำงาน ข้อผิดพลาด และความปลอดภัยของระบบ
- **Portfolio_Demo**: การใช้งานเพื่อสาธิตผลงานที่มีข้อมูลไม่เกิน 10,000 Property_Listing, 2,000 บัญชี และผู้ใช้ WebSocket พร้อมกันไม่เกิน 50 การเชื่อมต่อ
- **Zero_Cost_Budget**: ข้อจำกัดการใช้งานภายในโควตาไม่มีค่าใช้จ่ายของ Render, Cloudflare_R2 และบริการที่เกี่ยวข้อง โดยไม่รับประกันความพร้อมใช้งานต่อเนื่อง
- **REST_API**: API ผ่าน HTTPS ที่ใช้ทรัพยากรและรหัสสถานะ HTTP
- **WebSocket_API**: ช่องเชื่อมต่อสองทางสำหรับเหตุการณ์แชตแบบเรียลไทม์

## Assumptions and Open Questions

1. MVP ให้บริการข้อมูลคอนโดในประเทศไทย ราคาใช้สกุลเงินบาท พื้นที่ใช้ตารางเมตร และระยะทางใช้เมตรหรือกิโลเมตร
2. ระบบใช้พิกัด WGS84 และยอมรับละติจูดช่วง -90 ถึง 90 กับลองจิจูดช่วง -180 ถึง 180
3. การสมัครแบบอีเมลสร้าง Role เป็น `user`; การเลื่อน Role เป็น `agent` หรือ `admin` ทำโดย Admin เท่านั้น
4. Google_OAuth ที่มีอีเมลใหม่สร้างบัญชี Role `user`; Google_OAuth ที่มีอีเมลตรงกับ Local_Account เดิมต้องยืนยันรหัสผ่านของ Local_Account ก่อนสร้าง Linked_Identity เพื่อป้องกันการยึดบัญชี
5. MVP รองรับภาษาไทยและอังกฤษในข้อความ แต่ไม่มีการตัดคำไทยขั้นสูง การแก้คำผิด การค้นหาความหมายใกล้เคียง หรือการแปลภาษา
6. สูตร Value_Score ใช้น้ำหนักคงที่ ได้แก่ ความคุ้มค่าราคา 40 คะแนน ระยะทางขนส่ง 30 คะแนน สิ่งอำนวยความสะดวก 20 คะแนน และความครบถ้วนประกาศ 10 คะแนน; เกณฑ์ Normalization จะระบุเป็นเวอร์ชันและเปิดเผยผ่าน API
7. ข้อความแชตเก็บ 365 วัน, Search_Log เก็บ 180 วัน, Operational_Log เก็บ 30 วัน และข้อมูลบัญชีที่ผู้ใช้ขอลบจะถูกลบหรือทำให้ไม่ระบุตัวตนภายใน 30 วัน ยกเว้นข้อมูลที่จำเป็นต่อความปลอดภัยหรือข้อกฎหมาย
8. Cloudflare_R2 มีงบจัดเก็บรวมสำหรับเดโม 1 GB; Admin จัดการข้อมูลเมื่อการใช้งานถึง 90% ของงบ
9. ฐานข้อมูล PostgreSQL บน Render อาจมีการพักบริการ การหมดอายุ หรือข้อจำกัดตามแผนฟรี; Portfolio_Demo ไม่มี SLA และยอมรับ Cold_Start ไม่เกิน 60 วินาที
10. Frontend ในอนาคตจะอยู่บน Vercel; MVP ต้องรองรับ origin ที่กำหนดผ่าน configuration แต่ไม่รวมการสร้าง frontend
11. การส่งอีเมลรีเซ็ตรหัสผ่านและการยืนยันอีเมลขึ้นกับบริการอีเมลภายนอกที่มีโควตาฟรี; หากยังไม่เลือกผู้ให้บริการ การสาธิตอาจใช้ลิงก์อายุจำกัดจาก Operational_Log ในสภาพแวดล้อมที่ไม่ใช่ production
12. คำถามเปิดสำหรับรุ่นถัดไป ได้แก่ ผู้ให้บริการแผนที่ เกณฑ์รับรอง Agent นโยบายข้อกฎหมายฉบับ production และการย้ายไปแผนบริการแบบชำระเงินเมื่อเกิน Portfolio_Demo

## Out of Scope

- คำแนะนำ Property_Listing ด้วย AI หรือ machine learning
- การทำ personalization หรือ recommendation ranking จากพฤติกรรมผู้ใช้
- การใช้ LLM เพื่ออ่าน แปลง สรุป หรือสร้างคำค้นจากภาษาธรรมชาติ
- แชตบอต การสร้างข้อความอัตโนมัติ การสรุปบทสนทนา และ content generation
- การประเมินราคาด้วย AI, predictive analytics และ dynamic pricing
- การพัฒนา frontend สำหรับ Vercel, native mobile application, ระบบชำระเงิน, สัญญาเช่า และ e-signature
- SLA ระดับ production, multi-region failover, autoscaling แบบชำระเงิน และการรับประกัน zero downtime

## Requirements

### Requirement 1: สถาปัตยกรรมและขอบเขตเทคโนโลยี

**User Story:** ในฐานะผู้พัฒนา ฉันต้องการระบบหลังบ้านที่ใช้เทคโนโลยีตามขอบเขต เพื่อให้เดโมตรวจสอบและบำรุงรักษาได้

#### Acceptance Criteria

1. THE Condo_Finder_Backend SHALL ให้ REST_API และ WebSocket_API ด้วย NestJS และ TypeScript
2. THE Condo_Finder_Backend SHALL จัดเก็บข้อมูลถาวรใน PostgreSQL ที่เปิดใช้ PostGIS
3. WHEN Condo_Finder_Backend เข้าถึงข้อมูลที่ไม่ใช่ Spatial_Query, THE Condo_Finder_Backend SHALL ใช้ Prisma
4. WHEN Condo_Finder_Backend ดำเนินการ Spatial_Query, THE Condo_Finder_Backend SHALL ใช้ Raw_Spatial_SQL เท่านั้น
5. WHEN Condo_Finder_Backend ดำเนินการ Raw_Spatial_SQL, THE Condo_Finder_Backend SHALL ส่งค่าป้อนเข้าเป็นพารามิเตอร์แยกจากข้อความ SQL
6. THE Condo_Finder_Backend SHALL เปิดเผยหมายเลขเวอร์ชัน API ผ่านเส้นทาง REST_API

### Requirement 2: การลงทะเบียนและยืนยันตัวตนด้วยอีเมล

**User Story:** ในฐานะ User ฉันต้องการสร้างและใช้บัญชีอย่างปลอดภัย เพื่อเข้าถึงข้อมูลส่วนบุคคลของฉัน

#### Acceptance Criteria

1. WHEN ผู้สมัครส่งอีเมลและรหัสผ่านที่ผ่านการตรวจสอบ, THE Condo_Finder_Backend SHALL สร้าง Local_Account ที่มี Role `user`
2. IF อีเมลที่สมัครตรงกับอีเมลของบัญชีเดิมแบบไม่คำนึงถึงตัวพิมพ์, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 409 โดยไม่สร้างบัญชีซ้ำ
3. THE Condo_Finder_Backend SHALL กำหนดรหัสผ่านให้มีความยาว 12 ถึง 128 อักขระ
4. WHEN Condo_Finder_Backend จัดเก็บรหัสผ่าน, THE Condo_Finder_Backend SHALL จัดเก็บเฉพาะผลแฮชแบบใช้เกลือด้วยอัลกอริทึมต้านทานการถอดรหัสผ่าน
5. WHEN ข้อมูลเข้าสู่ระบบถูกต้อง, THE Condo_Finder_Backend SHALL ออก Access_Token อายุ 15 นาทีและ Refresh_Token อายุ 30 วัน
6. IF ข้อมูลเข้าสู่ระบบไม่ถูกต้อง, THEN THE Condo_Finder_Backend SHALL ตอบข้อความผิดพลาดแบบเดียวกันสำหรับอีเมลที่ไม่มีบัญชีและรหัสผ่านที่ไม่ถูกต้อง
7. WHEN User ออกจากระบบ, THE Condo_Finder_Backend SHALL เพิกถอน Token_Family ของเซสชันที่ออกจากระบบ

### Requirement 3: วงจร Access_Token และ Refresh_Token

**User Story:** ในฐานะผู้ถือบัญชี ฉันต้องการต่ออายุและเพิกถอนเซสชัน เพื่อจำกัดผลกระทบจากโทเคนรั่วไหล

#### Acceptance Criteria

1. WHEN Client ส่ง Refresh_Token ที่ใช้ได้, THE Condo_Finder_Backend SHALL ออก Access_Token และ Refresh_Token ชุดใหม่พร้อมเพิกถอน Refresh_Token เดิม
2. IF Condo_Finder_Backend ตรวจพบการใช้ Refresh_Token ที่ถูกหมุนเวียนหรือเพิกถอนแล้ว, THEN THE Condo_Finder_Backend SHALL เพิกถอน Refresh_Token ทั้ง Token_Family
3. IF Access_Token หมดอายุ มีลายเซ็นไม่ถูกต้อง หรือถูกเพิกถอน, THEN THE Condo_Finder_Backend SHALL ปฏิเสธทรัพยากรที่ต้องยืนยันตัวตนด้วยรหัสสถานะ 401
4. THE Condo_Finder_Backend SHALL จัดเก็บค่าแฮชของ Refresh_Token แทนค่า Refresh_Token ต้นฉบับ
5. WHEN ผู้ถือบัญชีเปลี่ยนรหัสผ่านหรือ Admin ระงับบัญชี, THE Condo_Finder_Backend SHALL เพิกถอน Token_Family ทั้งหมดของบัญชีภายใน 60 วินาที
6. THE Condo_Finder_Backend SHALL จำกัดบัญชีหนึ่งบัญชีให้มี Token_Family ที่ใช้งานพร้อมกันไม่เกิน 5 ชุด

### Requirement 4: Google_OAuth และการเชื่อมบัญชี

**User Story:** ในฐานะ User ฉันต้องการเข้าสู่ระบบด้วย Google โดยไม่สร้างบัญชีซ้ำ เพื่อใช้ข้อมูลส่วนบุคคลชุดเดียวกัน

#### Acceptance Criteria

1. WHEN Google_OAuth ส่งอีเมลที่ยืนยันแล้วและไม่ตรงกับบัญชีเดิม, THE Condo_Finder_Backend SHALL สร้างบัญชี Role `user` พร้อม Linked_Identity
2. IF Google_OAuth ไม่ส่งอีเมลหรือส่งอีเมลที่ยังไม่ยืนยัน, THEN THE Condo_Finder_Backend SHALL ปฏิเสธการเข้าสู่ระบบด้วยรหัสสถานะ 401
3. IF อีเมล Google_OAuth ตรงกับ Local_Account ที่ยังไม่มี Linked_Identity, THEN THE Condo_Finder_Backend SHALL ขอการยืนยันรหัสผ่านของ Local_Account ก่อนสร้าง Linked_Identity
4. WHEN เจ้าของ Local_Account ยืนยันรหัสผ่านสำเร็จภายใน 10 นาทีหลัง Google_OAuth callback, THE Condo_Finder_Backend SHALL สร้าง Linked_Identity โดยคง Role และข้อมูลบัญชีเดิม
5. IF การยืนยันการเชื่อมบัญชีหมดอายุหรือรหัสผ่านไม่ถูกต้อง, THEN THE Condo_Finder_Backend SHALL ยกเลิกคำขอเชื่อมบัญชีโดยไม่สร้างบัญชีใหม่
6. WHEN Google_OAuth ส่งตัวระบุ Google ที่ตรงกับ Linked_Identity, THE Condo_Finder_Backend SHALL เข้าสู่บัญชีที่เชื่อมไว้โดยไม่เปลี่ยน Role
7. THE Condo_Finder_Backend SHALL จำกัดบัญชีหนึ่งบัญชีให้มี Linked_Identity ของ Google ไม่เกินหนึ่งรายการ
8. WHEN ผู้ถือบัญชียกเลิก Linked_Identity, THE Condo_Finder_Backend SHALL คงวิธีเข้าสู่ระบบอย่างน้อยหนึ่งวิธีก่อนยืนยันการยกเลิก

### Requirement 5: Role และการอนุญาต

**User Story:** ในฐานะเจ้าของระบบ ฉันต้องการสิทธิ์ตาม Role และความเป็นเจ้าของ เพื่อป้องกันการเข้าถึงข้อมูลโดยไม่ได้รับอนุญาต

#### Acceptance Criteria

1. THE Condo_Finder_Backend SHALL กำหนด Role ให้บัญชีหนึ่งบัญชีมีค่าเดียวจาก `user`, `agent`, หรือ `admin`
2. WHEN User เรียกการทำงานของ User, THE Condo_Finder_Backend SHALL จำกัดข้อมูล Favorite, Comparison_List และ Conversation ให้เป็นข้อมูลของ User
3. WHEN Agent แก้ไขหรือลบ Property_Listing, THE Condo_Finder_Backend SHALL อนุญาตเฉพาะ Property_Listing ที่ Agent เป็นเจ้าของ
4. WHEN Admin เรียกงานดูแลระบบ, THE Condo_Finder_Backend SHALL ตรวจสอบ Role `admin` ก่อนดำเนินการ
5. IF บัญชีที่ยืนยันตัวตนไม่มี Role หรือความเป็นเจ้าของตามที่ endpoint กำหนด, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 403
6. IF คำขอไม่มีการยืนยันตัวตนสำหรับทรัพยากรส่วนบุคคล, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 401
7. WHEN Admin เปลี่ยน Role ของบัญชี, THE Condo_Finder_Backend SHALL บันทึก Admin ผู้ดำเนินการ บัญชีเป้าหมาย ค่าเดิม ค่าใหม่ และเวลา

### Requirement 6: วงจร Property_Listing และการกลั่นกรอง

**User Story:** ในฐานะ Agent ฉันต้องการจัดการประกาศของฉัน และในฐานะ Admin ฉันต้องการกลั่นกรองประกาศก่อนเผยแพร่

#### Acceptance Criteria

1. WHEN Agent สร้าง Property_Listing, THE Condo_Finder_Backend SHALL กำหนด Listing_Status เป็น `draft` และกำหนด Agent เป็นเจ้าของ
2. WHEN Agent บันทึก Property_Listing, THE Condo_Finder_Backend SHALL รองรับชื่อโครงการ ชื่อประกาศ คำอธิบาย ประเภทอสังหาริมทรัพย์ ราคา พื้นที่ จำนวนห้องนอน จำนวนห้องน้ำ ชั้น ที่อยู่ พิกัด และ Amenity
3. THE Condo_Finder_Backend SHALL กำหนดราคาเป็นจำนวนเต็มตั้งแต่ 0 ถึง 1,000,000,000 บาท
4. THE Condo_Finder_Backend SHALL กำหนดพื้นที่เป็นเลขทศนิยมมากกว่า 0 และไม่เกิน 10,000 ตารางเมตร
5. THE Condo_Finder_Backend SHALL กำหนดจำนวนห้องนอนและห้องน้ำเป็นจำนวนเต็มตั้งแต่ 0 ถึง 100
6. WHEN Agent ส่ง Property_Listing ที่มีฟิลด์บังคับครบเพื่อกลั่นกรอง, THE Condo_Finder_Backend SHALL เปลี่ยน Listing_Status จาก `draft` หรือ `rejected` เป็น `pending_review`
7. IF Property_Listing ขาดชื่อ ราคา พื้นที่ ที่อยู่ พิกัด หรือรูปภาพอย่างน้อยหนึ่งรูป, THEN THE Condo_Finder_Backend SHALL ปฏิเสธการส่งกลั่นกรองด้วยรหัสสถานะ 422
8. WHEN Admin อนุมัติ Property_Listing สถานะ `pending_review`, THE Condo_Finder_Backend SHALL เปลี่ยน Listing_Status เป็น `approved` พร้อมบันทึก Admin และเวลาอนุมัติ
9. WHEN Admin ปฏิเสธ Property_Listing สถานะ `pending_review`, THE Condo_Finder_Backend SHALL เปลี่ยน Listing_Status เป็น `rejected` พร้อมเหตุผลความยาว 1 ถึง 1,000 อักขระ
10. WHEN Agent แก้ไขฟิลด์ที่เผยแพร่ของ Property_Listing สถานะ `approved`, THE Condo_Finder_Backend SHALL เปลี่ยน Listing_Status เป็น `pending_review`
11. WHEN Agent เก็บ Property_Listing, THE Condo_Finder_Backend SHALL เปลี่ยน Listing_Status เป็น `archived` โดยคงข้อมูลสำหรับงานดูแลระบบ
12. WHILE Property_Listing มี Listing_Status อื่นนอกเหนือจาก `approved`, THE Condo_Finder_Backend SHALL ซ่อน Property_Listing จาก endpoint สาธารณะ

### Requirement 7: การค้นหาข้อความ ตัวกรอง และการแบ่งหน้า

**User Story:** ในฐานะ User ฉันต้องการค้นหาประกาศด้วยช่องค้นหาและตัวกรองที่ชัดเจน เพื่อหาคอนโดตามเกณฑ์โดยไม่ใช้ AI

#### Acceptance Criteria

1. WHEN Client ส่ง Manual_Text_Search, THE Condo_Finder_Backend SHALL ค้นหาแบบไม่คำนึงถึงตัวพิมพ์ในชื่อประกาศ ชื่อโครงการ เขต แขวง และคำอธิบาย
2. THE Condo_Finder_Backend SHALL จำกัด Manual_Text_Search ให้มีความยาว 1 ถึง 200 อักขระหลังตัดช่องว่างหัวท้าย
3. WHEN Client ส่ง Structured_Search, THE Condo_Finder_Backend SHALL รองรับตัวกรองราคาต่ำสุด ราคาสูงสุด ประเภทอสังหาริมทรัพย์ พื้นที่ต่ำสุด พื้นที่สูงสุด จำนวนห้องนอน จำนวนห้องน้ำ และ Amenity
4. WHEN Client ส่งตัวกรอง Amenity หลายค่า, THE Condo_Finder_Backend SHALL รองรับโหมดตรงทุกค่าและตรงอย่างน้อยหนึ่งค่า
5. WHEN Client ส่งตัวกรองหลายชนิด, THE Condo_Finder_Backend SHALL ใช้เงื่อนไขทุกชนิดร่วมกัน
6. IF ค่าต่ำสุดมากกว่าค่าสูงสุดหรือค่าตัวกรองอยู่นอกช่วงที่กำหนด, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 422 พร้อมชื่อฟิลด์ที่ผิด
7. WHEN Client ไม่ระบุลำดับผลลัพธ์, THE Condo_Finder_Backend SHALL เรียงตามเวลาปรับปรุงจากใหม่ไปเก่าและตัวระบุจากน้อยไปมากเป็นลำดับตัดสิน
8. WHEN Client ระบุลำดับผลลัพธ์, THE Condo_Finder_Backend SHALL รองรับราคาเพิ่ม ราคาลด ราคาเฉลี่ยต่อตารางเมตรเพิ่ม ราคาเฉลี่ยต่อตารางเมตรลด และเวลาปรับปรุง
9. WHEN Client ขอหน้าผลลัพธ์, THE Condo_Finder_Backend SHALL ใช้ Cursor และกำหนดขนาดหน้าเริ่มต้น 20 รายการกับค่าสูงสุด 100 รายการ
10. WHEN Condo_Finder_Backend ตอบผลค้นหา, THE Condo_Finder_Backend SHALL ส่งรายการ ขนาดหน้า Cursor หน้าถัดไป และจำนวนรวมแบบประมาณหรือแบบแน่นอนที่ระบุชนิดชัดเจน
11. WHILE ผู้เรียกใช้ endpoint สาธารณะ, THE Condo_Finder_Backend SHALL คืนเฉพาะ Property_Listing สถานะ `approved`
12. THE Condo_Finder_Backend SHALL ดำเนินการ Manual_Text_Search ด้วยการจับคู่ข้อความตามกฎที่ประกาศโดยไม่มี LLM หรือ AI

### Requirement 8: Radius_Search และ Nearest_Transit_Search

**User Story:** ในฐานะ User ฉันต้องการค้นหาตามรัศมีและสถานี BTS/MRT ที่ใกล้ที่สุด เพื่อประเมินทำเลด้วยระยะทางที่ตรวจสอบได้

#### Acceptance Criteria

1. WHEN Client ส่ง Radius_Search, THE Condo_Finder_Backend SHALL รับละติจูด ลองจิจูด และรัศมีตั้งแต่ 0.1 ถึง 50 กิโลเมตร
2. WHEN Condo_Finder_Backend ตอบ Radius_Search, THE Condo_Finder_Backend SHALL รวมเฉพาะ Property_Listing ที่ระยะทาง geodesic ไม่เกินรัศมีที่ร้องขอ
3. WHEN Condo_Finder_Backend ตอบ Radius_Search, THE Condo_Finder_Backend SHALL ส่งระยะทางจากจุดศูนย์กลางเป็นเมตรสำหรับแต่ละ Property_Listing
4. WHEN Client ขอ Nearest_Transit_Search, THE Condo_Finder_Backend SHALL รองรับประเภทสถานี `BTS`, `MRT`, หรือทั้งสองประเภท
5. WHEN Condo_Finder_Backend ตอบ Nearest_Transit_Search, THE Condo_Finder_Backend SHALL ส่ง Transit_Station ที่ใกล้ที่สุดและระยะทางเป็นเมตรสำหรับแต่ละ Property_Listing
6. WHEN Client ระบุระยะสูงสุดถึง Transit_Station, THE Condo_Finder_Backend SHALL ยอมรับค่าตั้งแต่ 100 ถึง 10,000 เมตร
7. WHEN Client ขอเรียงตาม Transit_Station ที่ใกล้ที่สุด, THE Condo_Finder_Backend SHALL เรียงตามระยะทางเพิ่มและตัวระบุ Property_Listing จากน้อยไปมากเป็นลำดับตัดสิน
8. IF พิกัด รัศมี ประเภทสถานี หรือระยะสูงสุดไม่ผ่านการตรวจสอบ, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 422 โดยไม่ดำเนินการ Spatial_Query
9. WHILE ฐานข้อมูลมี Property_Listing ไม่เกิน 10,000 รายการ, THE Condo_Finder_Backend SHALL ตอบ Spatial_Query หน้าละไม่เกิน 100 รายการภายใน 2 วินาทีที่เปอร์เซ็นไทล์ 95 โดยไม่นับ Cold_Start ของ Render

### Requirement 9: Map_Data

**User Story:** ในฐานะผู้ใช้แผนที่ ฉันต้องการข้อมูลประกาศเฉพาะพื้นที่ที่มองเห็น เพื่อแสดงหมุดโดยใช้ข้อมูลเท่าที่จำเป็น

#### Acceptance Criteria

1. WHEN Client ส่ง Map_Bounds ที่ถูกต้อง, THE Condo_Finder_Backend SHALL คืน Map_Data ของ Property_Listing สถานะ `approved` ภายใน Map_Bounds
2. THE Condo_Finder_Backend SHALL จำกัด Map_Data หนึ่งคำตอบไม่เกิน 500 หมุดหรือกลุ่มหมุด
3. WHEN จำนวน Property_Listing ภายใน Map_Bounds เกิน 500 รายการ, THE Condo_Finder_Backend SHALL คืนกลุ่มหมุดพร้อมจำนวนรายการและจุดกึ่งกลางของแต่ละกลุ่ม
4. WHEN จำนวน Property_Listing ภายใน Map_Bounds ไม่เกิน 500 รายการ, THE Condo_Finder_Backend SHALL คืนตัวระบุ พิกัด ราคา ชื่อย่อ รูปหลัก และประเภทอสังหาริมทรัพย์ของแต่ละหมุด
5. IF Map_Bounds มีค่าต่ำสุดมากกว่าหรือเท่ากับค่าสูงสุดหรือพิกัดอยู่นอกช่วง WGS84, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 422
6. WHEN Client ส่งตัวกรองค้นหาพร้อม Map_Bounds, THE Condo_Finder_Backend SHALL ใช้ตัวกรองเดียวกับ Structured_Search กับ Map_Data

### Requirement 10: รูปภาพและ Cloudflare_R2

**User Story:** ในฐานะ Agent ฉันต้องการอัปโหลดรูปประกาศไปยังที่เก็บออบเจ็กต์ เพื่อแยกไฟล์ออกจากฐานข้อมูลและควบคุมโควตา

#### Acceptance Criteria

1. WHEN Agent ขออัปโหลดรูปสำหรับ Property_Listing ที่ Agent เป็นเจ้าของ, THE Condo_Finder_Backend SHALL ออก Presigned_URL สำหรับอัปโหลดที่มีอายุไม่เกิน 10 นาที
2. THE Condo_Finder_Backend SHALL ยอมรับชนิดไฟล์ JPEG, PNG และ WebP เท่านั้น
3. THE Condo_Finder_Backend SHALL จำกัดไฟล์รูปหนึ่งไฟล์ไม่เกิน 5 MB และ Property_Listing หนึ่งรายการไม่เกิน 10 รูป
4. WHEN Client ยืนยันการอัปโหลดเสร็จ, THE Condo_Finder_Backend SHALL ตรวจสอบชนิด ขนาด และตำแหน่งออบเจ็กต์ก่อนผูกออบเจ็กต์กับ Property_Listing
5. IF ออบเจ็กต์ไม่ผ่านข้อกำหนดชนิด ขนาด หรือเจ้าของ, THEN THE Condo_Finder_Backend SHALL ปฏิเสธการผูกออบเจ็กต์ด้วยรหัสสถานะ 422
6. WHEN Agent ลบรูปที่ผูกกับ Property_Listing, THE Condo_Finder_Backend SHALL ลบความสัมพันธ์ทันทีและจัดคิวลบออบเจ็กต์ภายใน 24 ชั่วโมง
7. WHEN ออบเจ็กต์ที่อัปโหลดไม่ถูกผูกกับ Property_Listing ภายใน 24 ชั่วโมง, THE Condo_Finder_Backend SHALL จัดคิวลบออบเจ็กต์
8. WHILE การใช้พื้นที่ Cloudflare_R2 ถึงหรือเกิน 90% ของ 1 GB, THE Condo_Finder_Backend SHALL ระงับการออก Presigned_URL ใหม่และแจ้ง Admin
9. WHEN Condo_Finder_Backend ส่ง URL อ่านรูปที่ไม่เป็นสาธารณะ, THE Condo_Finder_Backend SHALL กำหนดอายุ Presigned_URL ไม่เกิน 60 นาที
10. THE Condo_Finder_Backend SHALL จัดเก็บข้อมูลไฟล์และคีย์ออบเจ็กต์ใน PostgreSQL โดยจัดเก็บเนื้อหาไฟล์ใน Cloudflare_R2

### Requirement 11: Favorite

**User Story:** ในฐานะ User ฉันต้องการบันทึกและเรียกดูประกาศโปรด เพื่อกลับมาพิจารณาภายหลัง

#### Acceptance Criteria

1. WHEN User เพิ่ม Property_Listing สถานะ `approved` เป็น Favorite, THE Condo_Finder_Backend SHALL สร้าง Favorite หนึ่งรายการสำหรับคู่ User และ Property_Listing
2. WHEN User เพิ่มคู่ User และ Property_Listing ที่เป็น Favorite อยู่แล้ว, THE Condo_Finder_Backend SHALL ตอบผลสำเร็จโดยไม่สร้างรายการซ้ำ
3. WHEN User ลบ Favorite, THE Condo_Finder_Backend SHALL ลบเฉพาะ Favorite ของ User
4. WHEN User ขอรายการ Favorite, THE Condo_Finder_Backend SHALL ใช้ Cursor พร้อมขนาดหน้าเริ่มต้น 20 และสูงสุด 100 รายการ
5. WHEN Property_Listing ที่เป็น Favorite เปลี่ยนเป็นสถานะอื่นจาก `approved`, THE Condo_Finder_Backend SHALL แสดงสถานะไม่พร้อมใช้งานแก่เจ้าของ Favorite โดยไม่เปิดเผยรายละเอียดที่ไม่เผยแพร่
6. IF User อ้างถึง Property_Listing ที่ไม่มีอยู่, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 404

### Requirement 12: Comparison_List และ Value_Score

**User Story:** ในฐานะ User ฉันต้องการเก็บรายการเปรียบเทียบและคะแนนความคุ้มค่าที่ทำซ้ำได้ เพื่อช่วยตัดสินใจโดยไม่ใช้ AI

#### Acceptance Criteria

1. WHEN User สร้าง Comparison_List, THE Condo_Finder_Backend SHALL จัดเก็บชื่อรายการความยาว 1 ถึง 100 อักขระและกำหนด User เป็นเจ้าของ
2. THE Condo_Finder_Backend SHALL จำกัด User หนึ่งบัญชีให้มี Comparison_List ไม่เกิน 10 รายการ
3. THE Condo_Finder_Backend SHALL จำกัด Comparison_List หนึ่งรายการให้มี Property_Listing ไม่เกิน 4 รายการ
4. WHEN User เพิ่ม Property_Listing เดิมใน Comparison_List เดิม, THE Condo_Finder_Backend SHALL ตอบผลสำเร็จโดยไม่สร้างสมาชิกซ้ำ
5. WHEN User ขอ Comparison_List, THE Condo_Finder_Backend SHALL คืนข้อมูลราคา ราคาต่อตารางเมตร ห้อง พื้นที่ Amenity ระยะถึง Transit_Station และ Value_Score ของสมาชิกแต่ละรายการ
6. THE Condo_Finder_Backend SHALL คำนวณ Value_Score ช่วง 0 ถึง 100 จากองค์ประกอบความคุ้มค่าราคา 40 คะแนน ระยะทางขนส่ง 30 คะแนน สิ่งอำนวยความสะดวก 20 คะแนน และความครบถ้วนประกาศ 10 คะแนน
7. WHEN Condo_Finder_Backend คำนวณ Value_Score ด้วยข้อมูลนำเข้าและเวอร์ชันสูตรเดียวกัน, THE Condo_Finder_Backend SHALL ให้ผลคะแนนเดียวกันถึงทศนิยมสองตำแหน่ง
8. WHEN Condo_Finder_Backend ตอบ Value_Score, THE Condo_Finder_Backend SHALL ส่งคะแนนย่อย น้ำหนัก เวอร์ชันสูตร และค่าข้อมูลที่ใช้คำนวณ
9. IF ข้อมูลที่จำเป็นต่อองค์ประกอบคะแนนไม่มีค่า, THEN THE Condo_Finder_Backend SHALL กำหนดคะแนนย่อยขององค์ประกอบดังกล่าวเป็น 0 พร้อมระบุเหตุผล
10. THE Condo_Finder_Backend SHALL คำนวณ Value_Score ด้วยกฎเชิงกำหนดตายตัวโดยไม่มี AI, machine learning หรือ personalization
11. WHEN Property_Listing ใน Comparison_List เปลี่ยนข้อมูลที่มีผลต่อคะแนน, THE Condo_Finder_Backend SHALL คำนวณ Value_Score ใหม่เมื่อมีการอ่าน Comparison_List ครั้งถัดไป

### Requirement 13: WebSocket chat แบบเรียลไทม์

**User Story:** ในฐานะ User ฉันต้องการสนทนากับ Agent แบบเรียลไทม์และอ่านประวัติย้อนหลัง เพื่อสอบถามรายละเอียดประกาศ

#### Acceptance Criteria

1. WHEN Client เปิด WebSocket_API, THE Condo_Finder_Backend SHALL ตรวจสอบ Access_Token ก่อนเข้าร่วม Conversation
2. IF Access_Token ของการเชื่อมต่อ WebSocket_API ไม่ถูกต้องหรือหมดอายุ, THEN THE Condo_Finder_Backend SHALL ปฏิเสธหรือปิดการเชื่อมต่อด้วยรหัสเหตุผลที่ระบุการยืนยันตัวตนล้มเหลว
3. WHEN User เริ่ม Conversation, THE Condo_Finder_Backend SHALL กำหนด User และ Agent เจ้าของ Property_Listing เป็นผู้เข้าร่วม
4. WHEN ผู้เข้าร่วมส่ง Chat_Message, THE Condo_Finder_Backend SHALL ตรวจสอบว่าบัญชีเป็นผู้เข้าร่วม Conversation ก่อนบันทึกข้อความ
5. THE Condo_Finder_Backend SHALL จำกัด Chat_Message เป็นข้อความ UTF-8 ความยาว 1 ถึง 2,000 อักขระ
6. WHEN Condo_Finder_Backend รับ Chat_Message ที่ผ่านการตรวจสอบ, THE Condo_Finder_Backend SHALL บันทึก Chat_Message ก่อนส่งเหตุการณ์ยืนยันและเหตุการณ์ถึงผู้รับ
7. WHEN Chat_Message ถูกบันทึกสำเร็จ, THE Condo_Finder_Backend SHALL ส่งตัวระบุข้อความและเวลาจากเซิร์ฟเวอร์กลับผู้ส่งภายใน 5 วินาทีที่เปอร์เซ็นไทล์ 95 โดยไม่นับช่วงขาดการเชื่อมต่อ
8. WHEN ผู้เข้าร่วมเชื่อมต่อใหม่พร้อมตัวระบุ Chat_Message ล่าสุด, THE Condo_Finder_Backend SHALL ส่ง Chat_Message ที่ใหม่กว่าตามลำดับเวลา
9. WHEN ผู้เข้าร่วมขอประวัติ Conversation, THE Condo_Finder_Backend SHALL ใช้ Cursor พร้อมขนาดหน้าเริ่มต้น 50 และสูงสุด 100 Chat_Message
10. WHEN Access_Token ของการเชื่อมต่อ WebSocket_API หมดอายุ, THE Condo_Finder_Backend SHALL แจ้ง Client ให้ยืนยันตัวตนใหม่และปิดการเชื่อมต่อภายใน 60 วินาที
11. WHEN Agent หรือ User อ่าน Chat_Message, THE Condo_Finder_Backend SHALL บันทึกเวลาที่อ่านสำหรับผู้เข้าร่วมรายนั้น
12. IF บัญชีที่ไม่ใช่ผู้เข้าร่วมขอเข้าถึง Conversation, THEN THE Condo_Finder_Backend SHALL ปฏิเสธด้วยรหัสสถานะ 403 หรือเหตุการณ์ WebSocket ที่เทียบเท่า
13. WHILE Client ขาดการเชื่อมต่อ, THE Condo_Finder_Backend SHALL คง Chat_Message ที่บันทึกแล้วไว้สำหรับการดึงประวัติหลังเชื่อมต่อใหม่
14. THE Condo_Finder_Backend SHALL จำกัดการส่ง Chat_Message ที่ 30 ข้อความต่อนาทีต่อบัญชี
15. IF Chat_Message เกิน Rate_Limit, THEN THE Condo_Finder_Backend SHALL ปฏิเสธข้อความพร้อมเวลาที่อนุญาตให้ลองใหม่

### Requirement 14: Search_Log ความเป็นส่วนตัว และการเก็บรักษาข้อมูล

**User Story:** ในฐานะเจ้าของระบบ ฉันต้องการเก็บข้อมูลการค้นหาแบบลดการระบุตัวตน เพื่อวิเคราะห์การปรับปรุงในอนาคตโดยจำกัดความเสี่ยงด้านความเป็นส่วนตัว

#### Acceptance Criteria

1. WHEN Condo_Finder_Backend ดำเนินการค้นหา, THE Condo_Finder_Backend SHALL สร้าง Search_Log ที่มีประเภทค้นหา ตัวกรอง คำค้นที่ถูกจำกัด ผลลัพธ์รวม ระยะเวลาตอบ เวลา และตัวระบุบัญชีแบบแฮชเมื่อมีบัญชี
2. THE Condo_Finder_Backend SHALL จำกัดคำค้นใน Search_Log ไม่เกิน 200 อักขระ
3. THE Condo_Finder_Backend SHALL ไม่จัดเก็บ Access_Token, Refresh_Token, รหัสผ่าน, เนื้อหา Chat_Message หรือข้อมูลรับรอง OAuth ใน Search_Log
4. WHEN Search_Log มีอายุครบ 180 วัน, THE Condo_Finder_Backend SHALL ลบ Search_Log ภายใน 24 ชั่วโมง
5. WHEN Chat_Message มีอายุครบ 365 วัน, THE Condo_Finder_Backend SHALL ลบหรือทำให้ Chat_Message ไม่ระบุตัวตนภายใน 24 ชั่วโมง
6. WHEN Operational_Log มีอายุครบ 30 วัน, THE Condo_Finder_Backend SHALL ลบ Operational_Log ภายใน 24 ชั่วโมง
7. WHEN เจ้าของบัญชียืนยันคำขอลบบัญชี, THE Condo_Finder_Backend SHALL ระงับบัญชีทันทีและลบหรือทำให้ PII ไม่ระบุตัวตนภายใน 30 วัน
8. WHEN Condo_Finder_Backend เก็บเหตุการณ์ความปลอดภัยที่จำเป็นหลังลบบัญชี, THE Condo_Finder_Backend SHALL แยกข้อมูลเหตุการณ์จาก PII และกำหนดอายุเก็บไม่เกิน 180 วัน
9. WHEN Admin ส่งออกสถิติการค้นหา, THE Condo_Finder_Backend SHALL คืนข้อมูลรวมที่ไม่มีอีเมล ชื่อ OAuth เนื้อหา Chat_Message หรือ Refresh_Token
10. THE Condo_Finder_Backend SHALL เปิดเผยนโยบายอายุเก็บ Search_Log, Chat_Message และ Operational_Log ผ่าน endpoint ข้อมูลระบบ

### Requirement 15: งาน Admin และสถิติ

**User Story:** ในฐานะ Admin ฉันต้องการดูแลผู้ใช้ ประกาศ และสถิติ เพื่อควบคุมเดโมและตรวจสอบกิจกรรมสำคัญ

#### Acceptance Criteria

1. WHEN Admin ขอรายการบัญชี, THE Condo_Finder_Backend SHALL รองรับตัวกรอง Role สถานะบัญชี วันที่สร้าง และข้อความค้นหาอีเมล
2. WHEN Admin ขอรายการ Property_Listing, THE Condo_Finder_Backend SHALL รองรับตัวกรอง Listing_Status เจ้าของ วันที่สร้าง และวันที่แก้ไข
3. WHEN Admin ระงับบัญชี, THE Condo_Finder_Backend SHALL ป้องกันการออก Access_Token ใหม่และเพิกถอน Token_Family ทั้งหมดภายใน 60 วินาที
4. WHEN Admin คืนสถานะบัญชี, THE Condo_Finder_Backend SHALL อนุญาตการยืนยันตัวตนครั้งใหม่โดยไม่คืน Token_Family ที่เคยเพิกถอน
5. WHEN Admin ขอ dashboard สถิติ, THE Condo_Finder_Backend SHALL คืนจำนวนบัญชีแยก Role จำนวน Property_Listing แยก Listing_Status จำนวน Favorite จำนวน Comparison_List จำนวน Conversation และจำนวนการค้นหาตามช่วงวันที่
6. WHEN Admin ขอข้อมูลแนวโน้ม, THE Condo_Finder_Backend SHALL รองรับช่วงวันที่ไม่เกิน 366 วันและการจัดกลุ่มรายวัน รายสัปดาห์ หรือรายเดือน
7. WHEN Admin ดำเนินการระงับบัญชี เปลี่ยน Role อนุมัติ ปฏิเสธ หรือเก็บ Property_Listing, THE Condo_Finder_Backend SHALL สร้าง Operational_Log ที่มีผู้ดำเนินการ เป้าหมาย การกระทำ เวลา และเหตุผล
8. WHEN endpoint รายการของ Admin ส่งผลลัพธ์, THE Condo_Finder_Backend SHALL ใช้ Cursor พร้อมขนาดหน้าเริ่มต้น 20 และสูงสุด 100 รายการ
9. IF บัญชี Role `admin` พยายามลด Role ของบัญชี Admin ที่ใช้งานได้รายสุดท้าย, THEN THE Condo_Finder_Backend SHALL ปฏิเสธคำขอด้วยรหัสสถานะ 409

### Requirement 16: การตรวจสอบข้อมูลและรูปแบบข้อผิดพลาด

**User Story:** ในฐานะผู้พัฒนา Client ฉันต้องการกฎตรวจสอบและข้อผิดพลาดที่สม่ำเสมอ เพื่อแก้ไขคำขอได้อย่างถูกต้อง

#### Acceptance Criteria

1. WHEN Condo_Finder_Backend รับ body, query หรือ path parameter, THE Condo_Finder_Backend SHALL ตรวจสอบชนิด ช่วง รูปแบบ และฟิลด์ที่อนุญาตก่อนดำเนินการทางธุรกิจ
2. IF คำขอมีฟิลด์ที่ไม่อนุญาตใน operation ที่แก้ไขข้อมูล, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 422 พร้อมชื่อฟิลด์
3. IF JSON มีรูปแบบไม่ถูกต้อง, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 400
4. IF การตรวจสอบค่าป้อนเข้าล้มเหลว, THEN THE Condo_Finder_Backend SHALL ตอบโครงสร้างข้อผิดพลาดที่มี `code`, `message`, `fieldErrors`, `requestId` และ `timestamp`
5. IF ทรัพยากรที่ร้องขอไม่มีอยู่หรือถูกซ่อนจาก Role ผู้เรียก, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 404 โดยไม่เปิดเผยการมีอยู่ของทรัพยากรที่ซ่อน
6. WHEN Condo_Finder_Backend รับข้อความผู้ใช้, THE Condo_Finder_Backend SHALL จัดเก็บและส่งออกข้อความด้วย UTF-8 พร้อมป้องกันการตีความข้อความเป็นคำสั่ง HTML หรือสคริปต์
7. THE Condo_Finder_Backend SHALL จำกัดขนาด JSON request body ไม่เกิน 1 MB โดยแยกการอัปโหลดรูปผ่าน Presigned_URL

### Requirement 17: ความปลอดภัยและ Rate_Limit

**User Story:** ในฐานะเจ้าของระบบ ฉันต้องการมาตรการความปลอดภัยและจำกัดการใช้งาน เพื่อป้องกันการใช้เดโมเกินโควตาและลดการโจมตีทั่วไป

#### Acceptance Criteria

1. THE Condo_Finder_Backend SHALL ให้บริการข้อมูลรับรองและข้อมูลส่วนบุคคลผ่าน HTTPS หรือ WSS เท่านั้นนอกสภาพแวดล้อม local development
2. THE Condo_Finder_Backend SHALL อ่าน secret และข้อมูลรับรองบริการจาก environment configuration โดยไม่ส่งค่า secret ผ่าน REST_API, WebSocket_API หรือ Operational_Log
3. WHEN Client ส่ง origin, THE Condo_Finder_Backend SHALL อนุญาต CORS เฉพาะ origin ที่กำหนดใน environment configuration รวมถึง Vercel frontend ในอนาคต
4. THE Condo_Finder_Backend SHALL กำหนด security headers สำหรับ REST_API ที่เรียกผ่าน browser
5. THE Condo_Finder_Backend SHALL จำกัด endpoint สมัคร เข้าสู่ระบบ รีเซ็ตรหัสผ่าน และ Google_OAuth callback รวมกันที่ 10 คำขอต่อนาทีต่อ IP_Address
6. THE Condo_Finder_Backend SHALL จำกัด endpoint ค้นหาสาธารณะที่ 60 คำขอต่อนาทีต่อบัญชีหรือ IP_Address
7. THE Condo_Finder_Backend SHALL จำกัด endpoint แก้ไขข้อมูลที่ 30 คำขอต่อนาทีต่อบัญชี
8. IF คำขอเกิน Rate_Limit, THEN THE Condo_Finder_Backend SHALL ตอบรหัสสถานะ 429 พร้อมค่า `Retry-After`
9. WHEN Condo_Finder_Backend บันทึก IP_Address เพื่อ Rate_Limit หรือความปลอดภัย, THE Condo_Finder_Backend SHALL จำกัดอายุข้อมูล IP_Address ไม่เกิน 30 วัน
10. WHEN Condo_Finder_Backend พบข้อผิดพลาดภายใน, THE Condo_Finder_Backend SHALL ส่งรหัสสถานะ 500 พร้อม `requestId` โดยไม่ส่ง stack trace, SQL, secret หรือข้อมูลรับรองแก่ Client
11. WHEN บัญชีล้มเหลวในการเข้าสู่ระบบครบ 10 ครั้งภายใน 15 นาที, THE Condo_Finder_Backend SHALL ระงับการเข้าสู่ระบบของบัญชีเป็นเวลา 15 นาที
12. WHILE บัญชีถูกระงับการเข้าสู่ระบบชั่วคราว, THE Condo_Finder_Backend SHALL ตอบข้อความทั่วไปที่ไม่เปิดเผยสถานะการมีอยู่ของอีเมล

### Requirement 18: ฐานข้อมูลเชิงพื้นที่และความถูกต้องของข้อมูล

**User Story:** ในฐานะผู้ดูแลระบบ ฉันต้องการข้อมูลเชิงพื้นที่ที่มีดัชนีและข้อจำกัด เพื่อให้คำค้นถูกต้องและทำงานในขนาดเดโม

#### Acceptance Criteria

1. THE Condo_Finder_Backend SHALL จัดเก็บตำแหน่ง Property_Listing และ Transit_Station ด้วยชนิดข้อมูล PostGIS ที่อ้างอิง WGS84
2. THE Condo_Finder_Backend SHALL สร้าง Spatial_Index บนตำแหน่ง Property_Listing
3. THE Condo_Finder_Backend SHALL สร้าง Spatial_Index บนตำแหน่ง Transit_Station
4. WHEN Condo_Finder_Backend เริ่ม release ที่มี schema ใหม่, THE Condo_Finder_Backend SHALL ดำเนินการ migration แบบมีเวอร์ชันก่อนรับ traffic
5. IF migration ล้มเหลว, THEN THE Condo_Finder_Backend SHALL หยุด release ใหม่และคง release ก่อนหน้าให้ตรวจสอบได้
6. WHEN Condo_Finder_Backend เขียนพิกัด, THE Condo_Finder_Backend SHALL ปฏิเสธพิกัดที่ไม่ใช่ตัวเลขหรืออยู่นอกช่วง WGS84
7. WHEN Property_Listing หรือ Transit_Station มีการเปลี่ยนพิกัด, THE Condo_Finder_Backend SHALL ใช้พิกัดใหม่ในการตอบ Spatial_Query ครั้งถัดไป
8. THE Condo_Finder_Backend SHALL บังคับความไม่ซ้ำของอีเมลบัญชีแบบไม่คำนึงถึงตัวพิมพ์ Favorite ต่อคู่ User และ Property_Listing และสมาชิกต่อคู่ Comparison_List และ Property_Listing
9. WHEN Condo_Finder_Backend ลบหรือเก็บทรัพยากรที่มีความสัมพันธ์, THE Condo_Finder_Backend SHALL รักษาความถูกต้องของ Favorite, Comparison_List, Conversation และข้อมูลกลั่นกรองตามนโยบายอายุเก็บ

### Requirement 19: การติดตั้งบน Render และการทำงานภายใต้ Zero_Cost_Budget

**User Story:** ในฐานะเจ้าของพอร์ตโฟลิโอ ฉันต้องการติดตั้ง backend และฐานข้อมูลบน Render โดยควบคุมโควตาฟรี เพื่อสาธิตระบบโดยไม่มีค่าใช้จ่ายประจำ

#### Acceptance Criteria

1. THE Condo_Finder_Backend SHALL รองรับการติดตั้งบริการ backend และ PostgreSQL บน Render ผ่าน environment configuration
2. THE Condo_Finder_Backend SHALL มี health endpoint ที่ตรวจสอบสถานะ process และการเชื่อมต่อ PostgreSQL
3. WHEN health endpoint ตรวจพบ process ทำงานและเชื่อมต่อ PostgreSQL ได้, THE Condo_Finder_Backend SHALL ตอบสถานะพร้อมใช้งานภายใน 5 วินาที
4. IF health endpoint เชื่อมต่อ PostgreSQL ไม่ได้ภายใน 5 วินาที, THEN THE Condo_Finder_Backend SHALL ตอบสถานะไม่พร้อมใช้งานโดยไม่เปิดเผย connection string
5. WHEN Render ปลุกบริการจาก Cold_Start, THE Condo_Finder_Backend SHALL พร้อมรับคำขอภายใน 60 วินาทีภายใต้ Portfolio_Demo
6. THE Condo_Finder_Backend SHALL รองรับ origin ของ frontend บน Vercel ผ่าน environment configuration โดยไม่ผูกกับโดเมนเดียวใน source configuration
7. WHILE การใช้ทรัพยากรอยู่ภายใน Portfolio_Demo, THE Condo_Finder_Backend SHALL ใช้เฉพาะองค์ประกอบที่อยู่ภายใน Zero_Cost_Budget
8. WHEN การใช้ฐานข้อมูล พื้นที่ Cloudflare_R2 หรือปริมาณคำขอถึง 80% ของโควตาที่กำหนด, THE Condo_Finder_Backend SHALL สร้างการแจ้งเตือนสำหรับ Admin
9. IF การทำงานจะเกินโควตาจัดเก็บที่กำหนด, THEN THE Condo_Finder_Backend SHALL ปฏิเสธการสร้างข้อมูลขนาดใหญ่รายการใหม่ด้วยรหัสสถานะ 507 พร้อมคำแนะนำให้ Admin ลดการใช้งาน
10. THE Condo_Finder_Backend SHALL ระบุในข้อมูลระบบว่า Portfolio_Demo ไม่มี SLA และความพร้อมใช้งานขึ้นกับข้อจำกัดแผนฟรี

### Requirement 20: ขอบเขตที่ไม่มี AI

**User Story:** ในฐานะผู้ประเมินพอร์ตโฟลิโอ ฉันต้องการแยกฟังก์ชันเชิงกำหนดตายตัวออกจาก AI อย่างชัดเจน เพื่อประเมินขอบเขตเวอร์ชันได้ถูกต้อง

#### Acceptance Criteria

1. THE Condo_Finder_Backend SHALL ดำเนินการค้นหาจากฟิลด์ ตัวกรอง การจับคู่ข้อความ และ Spatial_Query ที่ผู้ใช้ระบุโดยตรง
2. THE Condo_Finder_Backend SHALL คำนวณ Value_Score จากสูตรเชิงกำหนดตายตัวที่มีเวอร์ชันและน้ำหนักเปิดเผย
3. IF Client ส่งคำขอให้ตีความภาษาธรรมชาติเป็นตัวกรองด้วย LLM, THEN THE Condo_Finder_Backend SHALL ตอบว่าความสามารถดังกล่าวอยู่นอกขอบเขตของเวอร์ชัน
4. IF Client ส่งคำขอคำแนะนำเฉพาะบุคคลด้วย AI หรือ machine learning, THEN THE Condo_Finder_Backend SHALL ตอบว่าความสามารถดังกล่าวอยู่นอกขอบเขตของเวอร์ชัน
5. THE Condo_Finder_Backend SHALL ระบุ AI recommendation, LLM natural-language parsing, chatbot, generative content และ predictive pricing เป็นความสามารถนอกขอบเขตใน endpoint ข้อมูลระบบ
