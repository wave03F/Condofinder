# Design Document

## Overview

เอกสารนี้อธิบายการออกแบบ Condo_Finder_Backend ระบบหลังบ้านค้นหาคอนโดระดับพอร์ตโฟลิโอ/เดโม พัฒนาด้วย NestJS + TypeScript ใช้ PostgreSQL + PostGIS เป็นฐานข้อมูลหลัก โดยใช้ Prisma กับการเข้าถึงข้อมูลทั่วไป และใช้ Raw_Spatial_SQL แบบพารามิเตอร์เฉพาะ Spatial_Query ระบบให้บริการ REST_API และ WebSocket_API รองรับบัญชี 3 บทบาท (user, agent, admin) การจัดการประกาศและการกลั่นกรอง การค้นหาแบบมีโครงสร้าง/ข้อความ/เชิงพื้นที่ รายการโปรด รายการเปรียบเทียบพร้อม Value_Score เชิงกำหนดตายตัว แชตเรียลไทม์ และงานดูแลระบบ ทั้งหมดออกแบบให้ทำงานภายใน Zero_Cost_Budget บน Render และ Cloudflare_R2 โดยไม่มีความสามารถ AI/LLM

การออกแบบยึดตาม 20 requirements โดยตรง ทุกส่วนของ design จะอ้างอิงหมายเลข requirement ที่รองรับ

### เป้าหมายการออกแบบ

- **สอดคล้องข้อกำหนด**: ทุก component ต้อง trace กลับไปยัง requirement ได้
- **ปลอดภัยโดยปริยาย**: validation ก่อน business logic, พารามิเตอร์ทุก SQL, hash ทุก secret
- **เชิงกำหนดตายตัว**: การค้นหาและ Value_Score ไม่มี AI/ML/personalization
- **ประหยัดทรัพยากร**: ทำงานภายในโควตาฟรี รองรับ Cold_Start และ quota guard
- **ทดสอบได้**: แยกชั้น domain/service ออกจาก I/O เพื่อทดสอบหน่วยและ integration

### ขอบเขตนอกการออกแบบ

AI recommendation, LLM natural-language parsing, chatbot, generative content, predictive pricing, frontend, mobile, payment (Req 20, Out of Scope)

## Architecture

### High-Level Architecture

```
                        ┌─────────────────────────────────────────┐
                        │              Client (future FE)           │
                        └──────────────┬─────────────┬──────────────┘
                          HTTPS (REST) │             │ WSS (WebSocket)
                        ┌──────────────▼─────────────▼──────────────┐
                        │            NestJS Application               │
                        │  ┌───────────────────────────────────────┐ │
                        │  │ Global Middleware / Filters / Guards    │ │
                        │  │  - Helmet security headers (Req17.4)    │ │
                        │  │  - CORS allowlist (Req17.3)             │ │
                        │  │  - Body size limit 1MB (Req16.7)        │ │
                        │  │  - Rate limiting (Req17.5-7)            │ │
                        │  │  - ValidationPipe whitelist (Req16.1-2) │ │
                        │  │  - Global exception filter (Req16.4)    │ │
                        │  │  - JWT AuthGuard + RolesGuard (Req5)     │ │
                        │  └───────────────────────────────────────┘ │
                        │  ┌───────────┐  ┌───────────┐  ┌─────────┐  │
                        │  │ Auth      │  │ Listings   │  │ Search   │ │
                        │  │ Module    │  │ Module     │  │ Module   │ │
                        │  ├───────────┤  ├───────────┤  ├─────────┤  │
                        │  │ Users     │  │ Images     │  │ Spatial  │ │
                        │  │ Favorites │  │ Comparison │  │ Map      │ │
                        │  │ Chat (WS) │  │ Admin      │  │ Health   │ │
                        │  │ Logs      │  │ System     │  │ Quota    │ │
                        │  └───────────┘  └───────────┘  └─────────┘  │
                        └────┬───────────────┬───────────────┬────────┘
                     Prisma  │       Raw SQL  │        SDK    │
                    ┌────────▼──────┐  ┌───────▼───────┐  ┌───▼──────────┐
                    │  PostgreSQL   │  │ PostgreSQL    │  │ Cloudflare   │
                    │  + PostGIS    │  │ + PostGIS     │  │ R2 (objects) │
                    │  (Prisma ORM) │  │ (spatial SQL) │  │ presigned    │
                    └───────────────┘  └───────────────┘  └──────────────┘
```

### Technology Stack (Req 1, 19)

| ชั้น | เทคโนโลยี | เหตุผล / Requirement |
|------|-----------|----------------------|
| Runtime | Node.js LTS + TypeScript | Req 1.1 |
| Framework | NestJS | โครงสร้าง module/DI, รองรับ REST + WebSocket (Req 1.1) |
| ORM ทั่วไป | Prisma | Req 1.3 |
| Spatial | Raw parameterized SQL + PostGIS | Req 1.4, 1.5, 18 |
| Database | PostgreSQL + PostGIS (Render) | Req 1.2, 18, 19.1 |
| Object storage | Cloudflare R2 (S3-compatible SDK) | Req 10 |
| Realtime | NestJS WebSocket Gateway (`@nestjs/websockets`, socket.io หรือ ws) | Req 13 |
| Auth | JWT (access/refresh), argon2id hashing, Google OAuth | Req 2, 3, 4 |
| Validation | class-validator + class-transformer ผ่าน ValidationPipe | Req 16 |
| Rate limit | @nestjs/throttler + storage แบบกำหนด key ตาม IP/บัญชี | Req 17 |
| Security headers | helmet | Req 17.4 |
| Scheduling | @nestjs/schedule (cron ภายใน process) สำหรับ retention/cleanup | Req 10.6-7, 14.4-6 |

หมายเหตุ: ภายใต้ Zero_Cost_Budget จะไม่พึ่ง Redis เป็นค่าเริ่มต้น (Render free ไม่มี Redis ฟรีเสมอไป) — rate limit และ token-family tracking ใช้ PostgreSQL เป็น backing store โดย interface ถูกออกแบบให้เปลี่ยนไปใช้ Redis ได้ในอนาคต

### API Versioning (Req 1.6)

ใช้ URI versioning `/api/v1/...` ผ่าน NestJS `enableVersioning({ type: VersioningType.URI })` และเปิดเผยเวอร์ชันผ่าน `GET /api/v1/system/info`

## Module Design

แต่ละ module เป็น NestJS module มาตรฐาน (controller + service + repository/prisma) โครงสร้างโฟลเดอร์:

```
src/
  main.ts                     # bootstrap, global pipes/filters, versioning, helmet, cors
  app.module.ts
  common/
    config/                   # env config schema + validation
    prisma/                   # PrismaService, PrismaModule
    filters/                  # GlobalExceptionFilter (Req16.4, 17.10)
    pipes/                    # global ValidationPipe config
    guards/                   # JwtAuthGuard, RolesGuard, OwnershipGuard
    decorators/               # @Roles, @CurrentUser, @Public
    dto/                      # shared pagination/cursor DTOs
    interceptors/             # requestId, logging
    errors/                   # error codes, AppError
  modules/
    auth/                     # Req 2,3,4,17.5,17.11-12
    users/                    # Req 5.7 role change, profile
    listings/                 # Req 6,18
    images/                   # Req 10
    search/                   # Req 7,14 (text/structured/pagination + search log)
    spatial/                  # Req 8 (radius, nearest transit) - raw SQL
    map/                      # Req 9
    favorites/                # Req 11
    comparison/               # Req 12 (+ value-score service)
    chat/                     # Req 13 (WS gateway + REST history)
    admin/                    # Req 15
    system/                   # Req 1.6, 14.10, 19.10, 20.5 (public info)
    health/                   # Req 19.2-4
    quota/                    # Req 10.8, 19.8-9 (storage + request quota guard)
    retention/                # Req 14.4-8 scheduled cleanup
```

### Auth Module (Requirements 2, 3, 4, 17)

**Responsibilities**: การสมัคร/เข้าสู่ระบบด้วยอีเมล, วงจร token, Google OAuth + account linking, การป้องกัน brute force

**Key components**:
- `AuthController`: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/password/reset-request`, `POST /auth/password/reset`, `GET /auth/google`, `GET /auth/google/callback`, `POST /auth/google/link/confirm`, `POST /auth/google/unlink`
- `PasswordService`: argon2id hash/verify (Req 2.4). policy 12–128 chars (Req 2.3)
- `TokenService`: ออก access token (15 นาที) และ refresh token (30 วัน) (Req 2.5); เก็บ **hash** ของ refresh token (Req 3.4); รองรับ Token_Family และ rotation
- `RefreshTokenRepository` (Prisma): เก็บ token family, สถานะ (active/rotated/revoked), reuse detection (Req 3.1-2), จำกัด 5 family/บัญชี (Req 3.6)
- `GoogleOAuthService`: ตรวจ verified email (Req 4.1-2), การ link/unlink (Req 4.3-8)
- `LoginThrottleService`: ล็อกบัญชี 15 นาที หลังพลาด 10 ครั้งใน 15 นาที (Req 17.11-12)

**Token rotation & reuse detection (Req 3.1-2)**:

```
refresh(token):
  h = hash(token)
  record = find active refresh token by h
  if not found:
     # อาจเป็น token ที่ถูก rotate/revoke ไปแล้ว → reuse
     if exists rotated/revoked token with hash h:
        revoke entire Token_Family(record.familyId)   # Req 3.2
     return 401
  if record.status != active: revoke family; return 401
  issue new access + new refresh (same familyId, prev=record.id)
  mark record.status = rotated                          # Req 3.1
  return tokens
```

**Password change / suspend → revoke families ภายใน 60s (Req 3.5, 15.3)**: เขียน event ลงตาราง `token_revocations` ที่ทุกการตรวจ access token อ่านผ่าน (มี `tokenVersion`/`familyRevokedAt`) เพื่อให้มีผลทันทีโดยไม่ต้องรอ token หมดอายุ

**Account linking flow (Req 4.3-5)**:
```
google callback (email matches existing local, no linked identity):
  create pending-link challenge (TTL 10 นาที), return challenge id  # Req 4.3
POST /auth/google/link/confirm { challengeId, password }:
  if challenge expired -> cancel, 401                                # Req 4.5
  if password invalid  -> cancel, 401                                # Req 4.5
  create Linked_Identity, keep role & data                          # Req 4.4
```

### Users Module (Requirement 5)

- โปรไฟล์บัญชี, การเปลี่ยนรหัสผ่าน (trigger revoke families)
- `RolesGuard` + `OwnershipGuard` ใช้ร่วมทุก module (Req 5.1-6)
- การเปลี่ยน Role โดย Admin บันทึก audit (actor, target, old, new, time) (Req 5.7) — อยู่ใน Admin module แต่ share audit service

### Listings Module (Requirements 6, 18)

**State machine (Req 6)**:

```
                submit (fields complete + >=1 image)
   draft ─────────────────────────────────────► pending_review
     ▲                                              │  approve (admin)
     │ (create)                                     ▼
     │                                          approved
   rejected ◄──── reject(reason 1..1000) ── pending_review
     │ resubmit ──────────────────────────────► pending_review
     │
   edit published fields on approved ──────────► pending_review  (Req 6.10)
   archive (any) ──────────────────────────────► archived        (Req 6.11)
```

- Public endpoints คืนเฉพาะ `approved` (Req 6.12, 7.11)
- Validation ราคา 0..1e9 int (Req 6.3), พื้นที่ >0..10000 (Req 6.4), ห้อง 0..100 (Req 6.5)
- Submit ต้องมี ชื่อ ราคา พื้นที่ ที่อยู่ พิกัด และ ≥1 รูป ไม่งั้น 422 (Req 6.7)
- พิกัดเขียนผ่าน validation WGS84 + PostGIS geography (Req 18.1, 18.6)
- Approve/reject บันทึก admin + เวลา + เหตุผล (Req 6.8-9) → audit/operational log

### Images Module (Requirement 10)

- `POST /listings/:id/images/presign` → presigned PUT URL อายุ ≤10 นาที (Req 10.1) ตรวจเจ้าของ
- ยอมรับเฉพาะ JPEG/PNG/WebP (Req 10.2), ≤5MB/ไฟล์, ≤10 รูป/listing (Req 10.3)
- `POST /listings/:id/images/confirm` → HEAD object ตรวจ content-type/size/key แล้วผูก (Req 10.4-5)
- ลบรูป → ลบ relation ทันที + enqueue delete ภายใน 24h (Req 10.6)
- orphan object (ไม่ผูกภายใน 24h) → enqueue delete (Req 10.7) — cron ใน retention module
- storage ≥90% ของ 1GB → ระงับ presign + แจ้ง admin (Req 10.8) — ผ่าน Quota module
- read URL presigned ≤60 นาที (Req 10.9)
- เก็บ key/metadata ใน PostgreSQL, เนื้อหาใน R2 (Req 10.10)

### Search Module (Requirements 7, 14)

**Text + structured search (Prisma, ไม่ใช่ spatial)**:
- Manual_Text_Search: case-insensitive บน title/project/district/subdistrict/description (Req 7.1), 1..200 chars (Req 7.2), ใช้การจับคู่ข้อความตามกฎ ไม่มี AI (Req 7.12, 20.1)
- Structured filters: price min/max, type, area min/max, bedrooms, bathrooms, amenities (Req 7.3)
- Amenity match mode: ALL / ANY (Req 7.4); filters รวมด้วย AND (Req 7.5)
- min>max หรือ out-of-range → 422 + fieldErrors (Req 7.6)
- Sort: default updatedAt desc, id asc tiebreak (Req 7.7); options price asc/desc, price/m² asc/desc, updatedAt (Req 7.8)
- **Cursor pagination**: opaque base64 ของ (sortKey, id); default 20, max 100 (Req 7.9)
- Response: items, pageSize, nextCursor, total (ระบุ exact/approximate) (Req 7.10)

**Search logging (Req 14)** — ทุกการค้นหา (text/structured/spatial/map) เขียน Search_Log ผ่าน `SearchLogService`:
- fields: searchType, filters (redacted), query (≤200 chars), totalResults, durationMs, timestamp, hashedAccountId (Req 14.1-2)
- ไม่เก็บ token/password/chat/oauth (Req 14.3)

Value_Score ไม่อยู่ที่นี่ (อยู่ comparison) แต่ search ต้องไม่ leak non-approved (Req 7.11)

### Spatial Module (Requirement 8, 18)

ใช้ **Raw_Spatial_SQL แบบพารามิเตอร์** ผ่าน `PrismaService.$queryRaw` (parameterized) — ไม่ interpolate ค่าเข้า string (Req 1.5, 18)

**Radius_Search (Req 8.1-3)**:
```sql
SELECT id, ...,
  ST_Distance(location, ST_MakePoint($lng,$lat)::geography) AS distance_m
FROM listings
WHERE status = 'approved'
  AND ST_DWithin(location, ST_MakePoint($lng,$lat)::geography, $radius_m)
  AND <structured filters as parameters>
ORDER BY distance_m ASC, id ASC
LIMIT $limit;
```
- lat/lng WGS84, radius 0.1..50 km (Req 8.1); geodesic (geography type) distance ≤ radius (Req 8.2); distance เป็นเมตร (Req 8.3)

**Nearest_Transit_Search (Req 8.4-7)**:
```sql
-- lateral join หา transit station ที่ใกล้ที่สุด (type BTS/MRT/both)
SELECT l.id, ..., t.id AS station_id, t.name, t.line, dist.d AS transit_distance_m
FROM listings l
CROSS JOIN LATERAL (
  SELECT s.id, s.name, s.line,
    ST_Distance(l.location, s.location) AS d
  FROM transit_stations s
  WHERE ($type = 'both' OR s.station_type = $type)
  ORDER BY l.location <-> s.location
  LIMIT 1
) t
JOIN LATERAL (SELECT t.d AS d) dist ON true
WHERE l.status='approved'
  AND ($maxDist IS NULL OR t.d <= $maxDist)   -- 100..10000 m (Req 8.6)
ORDER BY transit_distance_m ASC, l.id ASC     -- Req 8.7
LIMIT $limit;
```
- station type BTS/MRT/both (Req 8.4); คืน nearest station + ระยะเมตร (Req 8.5)
- validation fail → 422 โดยไม่ทำ query (Req 8.8)
- ใช้ GiST spatial index บน listings.location และ transit_stations.location (Req 18.2-3) เพื่อประสิทธิภาพ ≤2s p95 ที่ ≤10k listings, ≤100/หน้า (Req 8.9)

### Map Module (Requirement 9)

- Input: Map_Bounds (minLat,minLng,maxLat,maxLng) + optional structured filters (Req 9.6)
- คืนเฉพาะ approved ใน bounds (Req 9.1)
- ≤500 pins: คืน id, coord, price, shortTitle, primaryImage, propertyType (Req 9.4)
- >500: server-side clustering (grid-based aggregation ด้วย PostGIS `ST_SnapToGrid` หรือ grid key) คืน cluster count + centroid (Req 9.2-3)
- bounds min≥max หรือ นอก WGS84 → 422 (Req 9.5)
- ใช้ raw spatial SQL (`ST_MakeEnvelope`, `&&`) parameterized

### Favorites Module (Requirement 11)

- add approved listing → idempotent unique (user,listing) (Req 11.1-2, 18.8)
- delete เฉพาะของ user (Req 11.3)
- list cursor 20/100 (Req 11.4)
- favorite ที่ listing ออกจาก approved → แสดง "unavailable" ไม่เปิดเผยรายละเอียด non-published (Req 11.5)
- listing ไม่มีอยู่ → 404 (Req 11.6)

### Comparison + Value_Score Module (Requirement 12, 20)

- Comparison_List: name 1..100 (Req 12.1), ≤10 list/user (Req 12.2), ≤4 members/list (Req 12.3), idempotent member (Req 12.4, 18.8)
- Read คืน price, price/m², rooms, area, amenities, transit distance, Value_Score ต่อสมาชิก (Req 12.5)

**ValueScoreService (deterministic, versioned) — Req 12.6-11, 20.2**:

```
Value_Score = priceValue(40) + transitDistance(30) + amenities(20) + completeness(10)
```
- weights คงที่, formulaVersion string (เช่น `"vs-1.0.0"`)
- Normalization rules ประกาศเป็นเวอร์ชันและเปิดเผยผ่าน API (Req 12.8, Assumption 6)
  - priceValue: normalize price-per-m² เทียบช่วงอ้างอิง (min/max ที่ประกาศไว้ต่อ formula version) — ยิ่งถูกต่อ m² ยิ่งได้คะแนน
  - transit: normalize ระยะถึง transit ที่ใกล้ที่สุด (0m→30, ≥ระยะ threshold→0)
  - amenities: สัดส่วน amenity ที่มี เทียบชุดที่ให้คะแนน
  - completeness: สัดส่วนฟิลด์บังคับ/ภาพที่ครบ
- deterministic: input+version เดียวกัน → ผลเท่ากันถึงทศนิยม 2 ตำแหน่ง (Req 12.7)
- response ส่ง subScores, weights, formulaVersion, inputs (Req 12.8)
- input ขาด → subScore=0 + reason (Req 12.9)
- ไม่มี AI/ML/personalization (Req 12.10, 20.2)
- recompute เมื่ออ่านครั้งถัดไปหลัง listing เปลี่ยน (Req 12.11) — คำนวณ on-read เสมอ (ไม่ cache หรือ cache แบบ invalidated by updatedAt)

### Chat Module (Requirement 13)

**WebSocket Gateway** (`/ws` namespace) + REST สำหรับประวัติ:
- connect ต้องมี valid access token; ไม่ผ่าน → close ด้วย reason auth failed (Req 13.1-2)
- start conversation: participants = user + agent เจ้าของ listing (Req 13.3)
- ส่งข้อความ: ตรวจ participant ก่อนบันทึก (Req 13.4, 13.12); 1..2000 UTF-8 chars (Req 13.5); UTF-8 safe, escape (Req 16.6)
- persist ก่อน emit ack + deliver (Req 13.6); ack มี messageId + serverTime ภายใน 5s p95 (Req 13.7)
- reconnect ด้วย last message id → ส่งข้อความใหม่กว่าเรียงเวลา (Req 13.8)
- history: REST cursor 50/100 (Req 13.9)
- token หมดอายุระหว่างเชื่อมต่อ → แจ้ง reauth + close ภายใน 60s (Req 13.10)
- read receipt: บันทึกเวลาอ่านต่อ participant (Req 13.11)
- messages persist ระหว่าง disconnect (Req 13.13)
- rate limit 30 msg/นาที/บัญชี (Req 13.14); เกิน → reject + retry-after (Req 13.15)

### Admin Module (Requirement 15)

- list accounts filter role/status/createdAt/email search (Req 15.1)
- list listings filter status/owner/created/updated (Req 15.2)
- suspend/restore account (Req 15.3-4) → suspend เพิกถอน families ≤60s + block token ใหม่; restore ไม่คืน family เดิม
- dashboard stats (Req 15.5), trends ≤366d group daily/weekly/monthly (Req 15.6)
- ทุก action สำคัญ → Operational_Log (actor, target, action, time, reason) (Req 15.7)
- cursor 20/100 (Req 15.8)
- ห้ามลด role ของ admin ที่ active คนสุดท้าย → 409 (Req 15.9)
- `AuditService`/`OperationalLogService` shared

### System Module (Requirements 1.6, 14.10, 19.10, 20.3-5)

`GET /api/v1/system/info` (public) คืน:
- apiVersion (Req 1.6)
- retention policy (Search_Log 180d, Chat 365d, Operational_Log 30d) (Req 14.10)
- SLA disclaimer: Portfolio_Demo ไม่มี SLA (Req 19.10)
- out-of-scope capabilities list: AI recommendation, LLM parsing, chatbot, generative, predictive pricing (Req 20.5)
- Value_Score formula weights + version + normalization (Req 12.8)

Endpoints ที่รับคำขอ AI/LLM parsing หรือ personalized recommendation → ตอบว่า out of scope (Req 20.3-4) — ทำผ่าน endpoint ที่คืน 400/422 + code `OUT_OF_SCOPE`

### Health Module (Requirement 19.2-5)

`GET /health` ตรวจ process + PostgreSQL connectivity (Req 19.2); พร้อม → ready ภายใน 5s (Req 19.3); เชื่อม DB ไม่ได้ใน 5s → not-ready โดยไม่เปิด connection string (Req 19.4)

### Quota Module (Requirements 10.8, 19.8-9)

- ติดตามการใช้ R2 storage และ request volume เทียบโควตา
- 80% → แจ้ง admin (Req 19.8); R2 ≥90% → ระงับ presign ใหม่ (Req 10.8)
- เกินโควตาจัดเก็บ → ปฏิเสธการสร้างข้อมูลใหญ่ 507 + คำแนะนำ (Req 19.9)

### Retention Module (Requirements 14.4-8, 10.6-7)

Cron (`@nestjs/schedule`) รายวัน:
- Search_Log >180d → ลบภายใน 24h (Req 14.4)
- Chat_Message >365d → ลบ/anonymize ภายใน 24h (Req 14.5)
- Operational_Log >30d → ลบภายใน 24h (Req 14.6)
- IP_Address data >30d → ลบ (Req 17.9)
- account deletion request → suspend ทันที + ลบ/anonymize PII ภายใน 30d (Req 14.7)
- security events หลังลบบัญชี → แยกจาก PII, retention ≤180d (Req 14.8)
- image object deletion queue + orphan cleanup (Req 10.6-7)

## Data Model (Prisma + PostGIS)

Prisma จัดการตารางส่วนใหญ่; คอลัมน์ `location` เป็น PostGIS `geography(Point,4326)` ที่ Prisma map เป็น `Unsupported("geography(Point,4326)")` และเข้าถึงเชิงพื้นที่ด้วย raw SQL

### Core entities

```prisma
model Account {
  id            String   @id @default(cuid())
  email         String   @unique                 // case-insensitive via citext/lower index (Req18.8)
  emailLower    String   @unique                  // enforce ci-uniqueness
  passwordHash  String?                           // null if oauth-only (Req2.4)
  role          Role     @default(USER)           // Req5.1
  status        AccountStatus @default(ACTIVE)     // ACTIVE/SUSPENDED/DELETION_PENDING
  tokenVersion  Int      @default(0)               // bump to invalidate (Req3.5)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  linkedIdentities LinkedIdentity[]
  refreshTokens RefreshToken[]
  listings      Listing[]      @relation("AgentListings")
  favorites     Favorite[]
  comparisons   ComparisonList[]
}

enum Role { USER AGENT ADMIN }
enum AccountStatus { ACTIVE SUSPENDED DELETION_PENDING }

model LinkedIdentity {                              // Req4
  id         String @id @default(cuid())
  accountId  String
  provider   String                                // "google"
  providerId String                                // google sub
  account    Account @relation(fields:[accountId], references:[id])
  @@unique([provider, providerId])
  @@unique([accountId, provider])                  // 1 google/account (Req4.7)
}

model RefreshToken {                                // Req3
  id         String @id @default(cuid())
  accountId  String
  familyId   String                                // Token_Family
  tokenHash  String @unique                        // store hash only (Req3.4)
  status     TokenStatus @default(ACTIVE)           // ACTIVE/ROTATED/REVOKED
  prevId     String?
  expiresAt  DateTime                               // 30d (Req2.5)
  createdAt  DateTime @default(now())
  account    Account @relation(fields:[accountId], references:[id])
  @@index([accountId, familyId, status])
}
enum TokenStatus { ACTIVE ROTATED REVOKED }

model LoginAttempt {                                // Req17.11-12
  id        String @id @default(cuid())
  emailLower String
  success   Boolean
  ip        String
  createdAt DateTime @default(now())
  @@index([emailLower, createdAt])
}

model Listing {                                     // Req6,18
  id            String @id @default(cuid())
  agentId       String
  projectName   String
  title         String
  description   String
  propertyType  String
  price         Int                                 // 0..1e9 (Req6.3)
  areaSqm       Decimal                             // >0..10000 (Req6.4)
  bedrooms      Int                                 // 0..100 (Req6.5)
  bathrooms     Int
  floor         Int?
  address       String
  district      String
  subdistrict   String
  latitude      Float                               // WGS84 mirror for validation
  longitude     Float
  location      Unsupported("geography(Point,4326)")? // PostGIS (Req18.1)
  status        ListingStatus @default(DRAFT)         // Req6.1
  rejectionReason String?
  approvedById  String?
  approvedAt    DateTime?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  agent         Account @relation("AgentListings", fields:[agentId], references:[id])
  images        ListingImage[]
  amenities     ListingAmenity[]
  @@index([status, updatedAt, id])                   // search/pagination (Req7.7,7.9)
}
enum ListingStatus { DRAFT PENDING_REVIEW APPROVED REJECTED ARCHIVED }

model Amenity { id String @id @default(cuid()) code String @unique name String }
model ListingAmenity {
  listingId String
  amenityId String
  @@id([listingId, amenityId])
}

model ListingImage {                                // Req10
  id         String @id @default(cuid())
  listingId  String?                                // null until bound
  objectKey  String @unique
  contentType String
  sizeBytes  Int
  isPrimary  Boolean @default(false)
  status     ImageStatus @default(PENDING)           // PENDING/BOUND/DELETE_QUEUED
  createdAt  DateTime @default(now())
  boundAt    DateTime?
  @@index([status, createdAt])                       // orphan cleanup (Req10.7)
}
enum ImageStatus { PENDING BOUND DELETE_QUEUED }

model TransitStation {                              // Req8,18
  id          String @id @default(cuid())
  name        String
  line        String
  stationType String                                // BTS/MRT
  latitude    Float
  longitude   Float
  location    Unsupported("geography(Point,4326)")?
}

model Favorite {                                    // Req11,18.8
  id        String @id @default(cuid())
  userId    String
  listingId String
  createdAt DateTime @default(now())
  @@unique([userId, listingId])
}

model ComparisonList {                              // Req12
  id      String @id @default(cuid())
  userId  String
  name    String
  createdAt DateTime @default(now())
  members ComparisonMember[]
}
model ComparisonMember {
  comparisonListId String
  listingId        String
  @@id([comparisonListId, listingId])               // unique member (Req18.8)
}

model Conversation {                                // Req13
  id         String @id @default(cuid())
  userId     String
  agentId    String
  listingId  String?
  createdAt  DateTime @default(now())
  @@unique([userId, agentId, listingId])
}
model ChatMessage {
  id             String @id @default(cuid())
  conversationId String
  senderId       String
  body           String                             // 1..2000 (Req13.5)
  createdAt      DateTime @default(now())
  @@index([conversationId, createdAt, id])           // history + reconnect (Req13.8-9)
}
model ChatRead {
  conversationId String
  participantId  String
  lastReadAt     DateTime
  @@id([conversationId, participantId])
}

model SearchLog {                                   // Req14
  id             String @id @default(cuid())
  searchType     String
  filters        Json
  query          String?                            // ≤200 (Req14.2)
  totalResults   Int
  durationMs     Int
  hashedAccountId String?                           // (Req14.1)
  createdAt      DateTime @default(now())
  @@index([createdAt])
}

model OperationalLog {                              // Req15.7,5.7
  id        String @id @default(cuid())
  actorId   String?
  targetId  String?
  action    String
  reason    String?
  metadata  Json?
  createdAt DateTime @default(now())
  @@index([createdAt])
}

model QuotaUsage {                                  // Req10.8,19.8-9
  id         String @id @default(cuid())
  resource   String @unique                         // "r2_storage_bytes", ...
  usedValue  BigInt
  limitValue BigInt
  updatedAt  DateTime @updatedAt
}
```

### Spatial setup (raw migration, Req 18)

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS citext;             -- ci email option
-- location columns เป็น geography(Point,4326)
CREATE INDEX listings_location_gix ON listings USING GIST (location);       -- Req18.2
CREATE INDEX transit_location_gix  ON transit_stations USING GIST (location);-- Req18.3
```
- Migration แบบมีเวอร์ชัน (Prisma Migrate) รันก่อนรับ traffic; migration ล้มเหลว → หยุด release, คง release เดิม (Req 18.4-5, ทำผ่าน deploy pipeline บน Render)
- Trigger/service sync `location` จาก lat/lng ทุกครั้งที่เขียน (Req 18.7)

## Cross-Cutting Concerns

### Validation & Error Format (Req 16)

- Global `ValidationPipe({ whitelist:true, forbidNonWhitelisted:true, transform:true })` → unknown field 422 (Req 16.1-2)
- malformed JSON → 400 (Req 16.3)
- `GlobalExceptionFilter` แปลงทุก error เป็น:
```json
{ "code": "...", "message": "...", "fieldErrors": {"field":"reason"},
  "requestId": "uuid", "timestamp": "ISO8601" }
```
(Req 16.4); 404 ไม่เปิดเผย hidden resource (Req 16.5, 5.5-6); 500 ไม่ leak stack/SQL/secret (Req 17.10)
- body size limit 1MB (Req 16.7); UTF-8 + escape (Req 16.6)
- `RequestIdInterceptor` แนบ requestId ทุก request/log

### Security (Req 17)

- helmet security headers (Req 17.4); HTTPS/WSS enforce นอก local (Req 17.1)
- CORS allowlist จาก env (Req 17.3, 19.6)
- secrets จาก env, ไม่ leak (Req 17.2)
- Rate limits (throttler, key = ip หรือ accountId):
  - auth group 10/min/IP (Req 17.5)
  - public search 60/min/account|IP (Req 17.6)
  - mutations 30/min/account (Req 17.7)
  - chat 30/min/account (Req 13.14)
  - เกิน → 429 + Retry-After (Req 17.8, 13.15)
- IP retention ≤30d (Req 17.9)

### Configuration (Req 19)

- `@nestjs/config` + schema validation (env) — DATABASE_URL, JWT secrets, R2 creds, GOOGLE_OAUTH, CORS_ORIGINS, quota limits
- ไม่ hardcode domain (Req 19.6); Render deploy via env (Req 19.1)

## Testing Strategy

| ระดับ | ขอบเขต | เครื่องมือ |
|-------|--------|-----------|
| Unit | services (TokenService rotation/reuse, ValueScoreService determinism, password policy, state machine, validation) | Jest |
| Integration | controllers + Prisma + PostGIS (auth flow, listing lifecycle, search, spatial, favorites, comparison, admin) | Jest + supertest + test PostgreSQL (มี PostGIS) |
| Spatial | radius/nearest/map correctness + parameterization | Jest + raw SQL against test DB |
| WebSocket | chat auth, persist-before-emit, reconnect, rate limit | Jest + socket client |
| Contract/error | error format, status codes, 401/403/404/422/429/500/507 | supertest |

**เกณฑ์เชิงกำหนดตายตัว**: ValueScoreService ต้องมี test ยืนยัน input+version เดียวกันได้ผลเท่ากันถึงทศนิยม 2 ตำแหน่ง (Req 12.7); reuse detection test ยืนยันการเพิกถอน Token_Family (Req 3.2)

**ประสิทธิภาพ**: seed ≤10k listings, ทดสอบ spatial p95 ≤2s (Req 8.9) — วัดใน CI/manual แยกจาก Cold_Start

## Requirements Traceability

| Requirement | รองรับโดย |
|-------------|-----------|
| 1 สถาปัตยกรรม | Technology Stack, API Versioning, Spatial Module |
| 2 register/auth email | Auth Module (PasswordService, TokenService) |
| 3 token lifecycle | Auth Module (TokenService, RefreshToken model) |
| 4 Google OAuth/link | Auth Module (GoogleOAuthService, LinkedIdentity) |
| 5 roles/authz | Guards, Users/Admin, OperationalLog |
| 6 listing lifecycle | Listings Module (state machine) |
| 7 text/filter/pagination | Search Module |
| 8 radius/nearest transit | Spatial Module (raw SQL) |
| 9 map data | Map Module |
| 10 images/R2 | Images + Quota + Retention |
| 11 favorites | Favorites Module |
| 12 comparison/value score | Comparison + ValueScoreService |
| 13 chat WS | Chat Module (Gateway) |
| 14 search log/privacy/retention | Search + Retention |
| 15 admin/stats | Admin Module |
| 16 validation/errors | ValidationPipe, GlobalExceptionFilter |
| 17 security/rate limit | Security cross-cutting, Throttler |
| 18 spatial DB/integrity | Data Model, spatial migration |
| 19 Render/zero-cost | Config, Health, Quota Modules |
| 20 no-AI scope | System Module, deterministic Search/Value_Score |
