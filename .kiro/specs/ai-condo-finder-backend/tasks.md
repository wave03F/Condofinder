# Implementation Plan

แผนงานนี้แปลง design เป็นงานเขียนโค้ดแบบเพิ่มทีละขั้น (test-driven) แต่ละงานอ้างอิง requirement ที่รองรับ ทำตามลำดับเพื่อให้ระบบ build และทดสอบได้ในทุกขั้น

- [x] 1. ตั้งค่าโครงสร้างโปรเจกต์และ foundation
  - สร้างโปรเจกต์ NestJS + TypeScript, ตั้งค่า tsconfig/eslint/prettier, script build/test
  - ติดตั้ง dependencies: @nestjs/*, prisma/@prisma/client, class-validator, class-transformer, @nestjs/config, @nestjs/throttler, helmet, argon2, jsonwebtoken/@nestjs/jwt, @nestjs/schedule, aws-sdk/@aws-sdk/client-s3 (R2), @nestjs/websockets + gateway adapter
  - ตั้งค่า `@nestjs/config` + schema validation ของ env (DATABASE_URL, JWT secrets, R2, GOOGLE_OAUTH, CORS_ORIGINS, quota limits)
  - main.ts: enableVersioning URI (`/api/v1`), helmet, CORS allowlist จาก env, body limit 1MB
  - _Requirements: 1.1, 1.6, 16.7, 17.1, 17.2, 17.3, 17.4, 19.6_

- [x] 2. ตั้งค่า Prisma, PostGIS และ data model
- [x] 2.1 กำหนด Prisma schema ตาม design (Account, Role, RefreshToken, LinkedIdentity, LoginAttempt, Listing, Amenity, ListingImage, TransitStation, Favorite, ComparisonList/Member, Conversation, ChatMessage, ChatRead, SearchLog, OperationalLog, QuotaUsage)
  - ใส่ unique/index ตาม design รวม ci-unique email, favorite (user,listing), comparison member
  - _Requirements: 5.1, 18.8_
- [x] 2.2 สร้าง migration เปิด extension postgis + citext, เพิ่มคอลัมน์ `location geography(Point,4326)` และ GiST index บน listings/transit_stations
  - เพิ่ม migration/trigger sync `location` จาก lat/lng
  - _Requirements: 1.2, 18.1, 18.2, 18.3, 18.6, 18.7_
- [x] 2.3 สร้าง PrismaService/PrismaModule และ seed script (amenities มาตรฐาน, transit stations ตัวอย่าง)
  - เขียน integration test ยืนยันเชื่อมต่อ DB และ PostGIS พร้อมใช้งาน
  - _Requirements: 1.3, 18.1_

- [x] 3. สร้าง cross-cutting foundation (validation, error, requestId)
- [x] 3.1 ตั้งค่า global ValidationPipe (whitelist, forbidNonWhitelisted, transform) และ malformed-JSON handling
  - _Requirements: 16.1, 16.2, 16.3_
- [x] 3.2 สร้าง GlobalExceptionFilter คืนโครงสร้าง { code, message, fieldErrors, requestId, timestamp } และ 500 ไม่ leak stack/SQL/secret
  - สร้าง RequestIdInterceptor และ AppError/error-code catalog
  - เขียน test รูปแบบ error สำหรับ 400/401/403/404/422/500
  - _Requirements: 16.4, 16.5, 16.6, 17.10_
- [x] 3.3 สร้าง shared cursor-pagination DTO/helper (encode/decode opaque cursor, default/max page size)
  - _Requirements: 7.9, 11.4, 13.9, 15.8_

- [x] 4. Auth: password และ email register/login
- [x] 4.1 PasswordService (argon2id hash/verify) + policy 12..128 chars
  - unit test policy และ hashing
  - _Requirements: 2.3, 2.4_
- [x] 4.2 register endpoint สร้าง Local_Account role user, ci-unique email 409
  - _Requirements: 2.1, 2.2, 5.1_
- [x] 4.3 TokenService ออก access 15m + refresh 30d, เก็บ hash ของ refresh, จำกัด 5 family/บัญชี
  - login/logout endpoints, logout เพิกถอน Token_Family, error เดียวกันสำหรับ email ไม่มี/รหัสผิด
  - _Requirements: 2.5, 2.6, 2.7, 3.4, 3.6_
- [x] 4.4 refresh endpoint: rotation + reuse detection เพิกถอนทั้ง family, ปฏิเสธ token หมดอายุ/เพิกถอน 401
  - unit test reuse detection เพิกถอน family
  - _Requirements: 3.1, 3.2, 3.3_
- [x] 4.5 กลไก revoke ทันที (tokenVersion/family revoked) ให้ password change/suspend เพิกถอน families ≤60s
  - _Requirements: 3.5_
- [x] 4.6 LoginThrottleService ล็อกบัญชี 15m หลังพลาด 10 ครั้ง/15m และตอบข้อความทั่วไป
  - _Requirements: 17.11, 17.12_

- [x] 5. Auth: Google OAuth และ account linking
- [x] 5.1 GoogleOAuthService ตรวจ verified email; email ใหม่ → สร้าง user + LinkedIdentity; ไม่มี/ยังไม่ยืนยัน email → 401
  - _Requirements: 4.1, 4.2_
- [x] 5.2 flow เชื่อมบัญชี: email ตรง local ที่ยังไม่ link → challenge (TTL 10m); confirm ด้วยรหัสผ่านสำเร็จ → สร้าง LinkedIdentity คง role/data; หมดอายุ/ผิด → ยกเลิก 401
  - _Requirements: 4.3, 4.4, 4.5_
- [x] 5.3 login ด้วย google id ที่ link แล้ว → เข้าบัญชีเดิมไม่เปลี่ยน role; จำกัด 1 google/บัญชี; unlink คงวิธี login ≥1 วิธี
  - _Requirements: 4.6, 4.7, 4.8_
- [x] 5.4 rate limit กลุ่ม auth (register/login/reset/oauth callback) 10/min/IP → 429 + Retry-After
  - _Requirements: 17.5, 17.8_

- [x] 6. Authorization guards และ Users module
- [x] 6.1 JwtAuthGuard, RolesGuard, OwnershipGuard, @Roles/@CurrentUser/@Public decorators
  - จำกัด user data (favorites/comparison/conversation) เป็นของ user; agent listing ตามเจ้าของ; admin ตรวจ role; 401/403 ตามกรณี
  - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6_
- [x] 6.2 Users profile + change password (trigger revoke families), AuditService/OperationalLogService shared
  - _Requirements: 3.5_

- [x] 7. Listings module และ lifecycle
- [x] 7.1 CRUD listing + validation ฟิลด์ (price 0..1e9 int, area >0..10000, rooms 0..100, พิกัด WGS84), create → draft owner=agent
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 18.6_
- [x] 7.2 submit-for-review: draft/rejected → pending_review เมื่อฟิลด์บังคับ+≥1 รูปครบ, ไม่ครบ → 422
  - _Requirements: 6.6, 6.7_
- [x] 7.3 admin approve/reject: approved (บันทึก admin+เวลา) / rejected (เหตุผล 1..1000), edit published fields ของ approved → pending_review, archive → archived
  - บันทึก OperationalLog ทุก action
  - _Requirements: 6.8, 6.9, 6.10, 6.11, 15.7_
- [x] 7.4 ซ่อน listing ที่ไม่ใช่ approved จาก public endpoints
  - integration test lifecycle ครบ
  - _Requirements: 6.12, 7.11_

- [x] 8. Images module (Cloudflare R2)
- [x] 8.1 R2 client wrapper (presigned PUT/GET), presign upload ≤10m ตรวจเจ้าของ, ยอมรับ JPEG/PNG/WebP, ≤5MB, ≤10 รูป/listing
  - _Requirements: 10.1, 10.2, 10.3_
- [x] 8.2 confirm upload: HEAD object ตรวจ type/size/key แล้วผูก; ไม่ผ่าน → 422; read URL ≤60m; เก็บ key/metadata ใน DB
  - _Requirements: 10.4, 10.5, 10.9, 10.10_

- [x] 9. Search module (text/structured/pagination + search log)
- [x] 9.1 Manual_Text_Search case-insensitive (title/project/district/subdistrict/description), 1..200 chars, no-AI matching
  - _Requirements: 7.1, 7.2, 7.12, 20.1_
- [x] 9.2 structured filters (price/type/area/rooms/amenities), amenity ALL/ANY, AND รวม, validation min>max/out-of-range → 422 + field
  - _Requirements: 7.3, 7.4, 7.5, 7.6_
- [x] 9.3 sort (default updatedAt desc,id asc; options price/price-per-m²/updatedAt) + cursor pagination 20/100 + response {items,pageSize,nextCursor,total(type)}
  - _Requirements: 7.7, 7.8, 7.9, 7.10_
- [x] 9.4 SearchLogService เขียน Search_Log ทุกการค้นหา (type/filters redacted/query≤200/total/duration/time/hashedAccountId) โดยไม่เก็บ secret/chat/oauth
  - _Requirements: 14.1, 14.2, 14.3_
- [x] 9.5 rate limit public search 60/min/account|IP → 429
  - _Requirements: 17.6, 17.8_

- [x] 10. Spatial module (raw parameterized SQL)
- [x] 10.1 Radius_Search: รับ lat/lng + radius 0.1..50km, ST_DWithin geodesic, คืน distance เมตร, order distance,id, parameterized
  - _Requirements: 8.1, 8.2, 8.3, 1.4, 1.5_
- [x] 10.2 Nearest_Transit_Search: type BTS/MRT/both, lateral nearest, maxDist 100..10000m, คืน station+ระยะเมตร, order distance,id
  - _Requirements: 8.4, 8.5, 8.6, 8.7_
- [x] 10.3 validation fail → 422 โดยไม่ทำ query; hook SearchLog; performance test seed 10k p95 ≤2s
  - _Requirements: 8.8, 8.9_

- [x] 11. Map module
- [x] 11.1 Map_Bounds query (approved ใน bounds) + structured filters เดียวกับ search, bounds min≥max/นอก WGS84 → 422
  - _Requirements: 9.1, 9.5, 9.6_
- [x] 11.2 ≤500 คืน pin detail (id/coord/price/shortTitle/primaryImage/type); >500 clustering (grid) คืน count+centroid, จำกัด ≤500 หมุด/กลุ่ม
  - _Requirements: 9.2, 9.3, 9.4_

- [x] 12. Favorites module
  - add approved idempotent unique(user,listing); delete เฉพาะของ user; list cursor 20/100; listing ออกจาก approved → unavailable ไม่ leak; listing ไม่มี → 404
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 18.8_

- [x] 13. Comparison + Value_Score module
- [x] 13.1 ComparisonList CRUD: name 1..100, ≤10/user, ≤4 members/list, idempotent member
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 18.8_
- [x] 13.2 ValueScoreService เชิงกำหนดตายตัว (price 40 / transit 30 / amenities 20 / completeness 10), formulaVersion + normalization ประกาศไว้, input ขาด → subScore 0 + reason
  - unit test determinism (input+version เดียวกัน = ผลเท่ากันถึงทศนิยม 2 ตำแหน่ง)
  - _Requirements: 12.6, 12.7, 12.9, 12.10, 20.2_
- [x] 13.3 read comparison คืน price/price-per-m²/rooms/area/amenities/transit distance/Value_Score พร้อม subScores/weights/version/inputs, recompute on-read
  - _Requirements: 12.5, 12.8, 12.11_

- [x] 14. Chat module (WebSocket + REST history)
- [x] 14.1 WebSocket gateway: auth access token ตอน connect, ไม่ผ่าน → close reason auth; token หมดอายุระหว่างเชื่อมต่อ → แจ้ง reauth + close ≤60s
  - _Requirements: 13.1, 13.2, 13.10_
- [x] 14.2 start conversation participants = user + agent เจ้าของ listing; ส่งข้อความตรวจ participant ก่อนบันทึก; non-participant → 403/event; 1..2000 UTF-8 + escape
  - _Requirements: 13.3, 13.4, 13.5, 13.12, 16.6_
- [x] 14.3 persist ก่อน emit ack+deliver, ack {messageId, serverTime} ≤5s p95; read receipt บันทึกเวลาอ่าน
  - _Requirements: 13.6, 13.7, 13.11_
- [x] 14.4 reconnect ด้วย last message id ส่งข้อความใหม่กว่าเรียงเวลา; REST history cursor 50/100; persist ระหว่าง disconnect
  - _Requirements: 13.8, 13.9, 13.13_
- [x] 14.5 chat rate limit 30/min/บัญชี เกิน → reject + retry-after
  - _Requirements: 13.14, 13.15_

- [x] 15. Admin module และสถิติ
- [x] 15.1 list accounts (filter role/status/created/email) + list listings (filter status/owner/created/updated), cursor 20/100
  - _Requirements: 15.1, 15.2, 15.8_
- [x] 15.2 suspend (block token ใหม่ + เพิกถอน family ≤60s) / restore (ไม่คืน family เดิม); change role บันทึก audit; ห้ามลด role admin active คนสุดท้าย → 409
  - _Requirements: 15.3, 15.4, 5.7, 15.9_
- [x] 15.3 dashboard stats (accounts by role, listings by status, favorites, comparisons, conversations, searches by date) + trends ≤366d daily/weekly/monthly; export ไม่มี PII
  - _Requirements: 15.5, 15.6, 14.9_
- [x] 15.4 OperationalLog ทุก admin action (actor/target/action/time/reason)
  - _Requirements: 15.7_

- [x] 16. System, Health, Quota modules
- [x] 16.1 GET /system/info: apiVersion, retention policy, SLA disclaimer, out-of-scope list, value-score formula
  - endpoints ปฏิเสธคำขอ LLM parsing / personalized recommendation → OUT_OF_SCOPE
  - _Requirements: 1.6, 14.10, 19.10, 20.3, 20.4, 20.5, 12.8_
- [x] 16.2 Health endpoint ตรวจ process + PostgreSQL, ready ≤5s, DB ล้มเหลว → not-ready ไม่ leak connection string
  - _Requirements: 19.2, 19.3, 19.4_
- [x] 16.3 Quota module: ติดตาม R2 storage + request volume; 80% แจ้ง admin; R2 ≥90% ระงับ presign; เกินโควตา → 507 + คำแนะนำ
  - _Requirements: 10.8, 19.8, 19.9_

- [x] 17. Retention module (scheduled cleanup)
  - cron รายวัน: Search_Log>180d, Chat>365d (ลบ/anon), Operational_Log>30d, IP data>30d; image delete queue + orphan>24h; account deletion suspend ทันที + ลบ/anon PII ≤30d; security events แยก PII ≤180d
  - _Requirements: 10.6, 10.7, 14.4, 14.5, 14.6, 14.7, 14.8, 17.9_

- [x] 18. Rate limiting wiring และ security hardening ครบวง
  - เชื่อม throttler ทุกกลุ่ม (auth 10/IP, search 60, mutation 30, chat 30) key ตาม IP/account, 429 + Retry-After ทุกจุด
  - ตรวจ HTTPS/WSS enforce, security headers, CORS allowlist, no-secret-leak แบบ end-to-end
  - _Requirements: 17.5, 17.6, 17.7, 17.8, 13.14_

- [x] 19. Migration/deploy readiness (Render)
  - ตั้งค่า deploy ให้รัน versioned migration ก่อนรับ traffic; migration ล้มเหลว → หยุด release คงตัวเดิม
  - เอกสาร env config สำหรับ Render + Vercel origin; ยืนยัน Cold_Start readiness ≤60s
  - _Requirements: 18.4, 18.5, 19.1, 19.5, 19.7, 19.6_

- [x] 20. Integration และ end-to-end verification
  - รวม test flows: auth+token lifecycle, listing lifecycle+moderation, search+spatial+map, favorites, comparison+value score, chat, admin, retention
  - ยืนยัน error format/status codes ครบ (400/401/403/404/422/429/500/507)
  - รัน build + test suite ทั้งหมดให้ผ่าน
  - _Requirements: 16.4, 5.5, 5.6, 20.1, 20.2_
