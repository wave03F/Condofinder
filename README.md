# Condo Finder

แพลตฟอร์มค้นหาคอนโด/อสังหาริมทรัพย์ (portfolio/demo) แบบ full-stack ที่เน้นความ **deterministic**
ครอบคลุมตั้งแต่การสมัคร/ยืนยันตัวตน การลงประกาศของเอเจนต์และการกลั่นกรองโดยแอดมิน
การค้นหาด้วยตัวกรอง + การค้นหาเชิงพื้นที่ (PostGIS) รายการโปรด การเปรียบเทียบพร้อม **Value Score**
เชิงสูตรที่ตรวจสอบย้อนได้ และแชทเรียลไทม์ระหว่างผู้ใช้กับเอเจนต์

> **สำคัญ — ระบบนี้ไม่ใช้ AI/LLM.**
> การค้นหาและการให้คะแนนทั้งหมดเป็น **deterministic** (text matching + สูตรถ่วงน้ำหนักคงที่)
> ความสามารถกลุ่ม AI ถูกกำหนดให้อยู่นอกขอบเขต (out-of-scope) อย่างชัดเจนในโค้ด:
> `POST /api/system/nl-search` และ `POST /api/system/recommendations` จะตอบ `400 OUT_OF_SCOPE` เสมอ
> (ดู `Backend/src/modules/system/system.controller.ts`)

---

## A. ภาพรวมโปรเจกต์

**Condo Finder** ประกอบด้วย backend (NestJS API) และ frontend (Next.js) แยกโฟลเดอร์
frontend เรียก backend แบบ same-origin ผ่าน `/api/*` (Next.js rewrite → ไม่มี CORS ในเบราว์เซอร์)
ส่วนแชทเชื่อมตรงไปยัง Socket.IO gateway ที่ namespace `/ws/chat`

### Features หลัก (พบจริงในโค้ด)

- **Authentication** — สมัคร/ล็อกอินด้วยอีเมล+รหัสผ่าน (Argon2), JWT access + refresh token
  แบบ **rotation ต่อ family + reuse detection**, lockout เมื่อล็อกอินผิดซ้ำ, Google OAuth + account linking
- **บทบาท (RBAC)** — `USER`, `AGENT`, `ADMIN` บังคับผ่าน `RolesGuard`
- **Listings + Moderation** — เอเจนต์สร้าง/แก้ไขประกาศ, state machine
  `DRAFT → PENDING_REVIEW → APPROVED/REJECTED → ARCHIVED`, แอดมิน approve/reject พร้อม operational log
- **รูปภาพผ่าน Presigned URL** — อัปโหลดตรงไป object storage (S3/R2), ยืนยันด้วย HEAD, จำกัด type/size/จำนวน
- **Search (deterministic)** — ตัวกรองแบบ structured + text `contains` (ไม่ใช้ AI), cursor pagination
- **Spatial (PostGIS)** — ค้นหาในรัศมี (`ST_DWithin`) และหาสถานีขนส่งใกล้สุด (`<->` / `ST_Distance`)
  ด้วย raw parameterized SQL
- **Favorites** — บันทึกรายการโปรดแบบ idempotent
- **Comparison + Value Score** — เปรียบเทียบประกาศ (สูงสุด 4 ต่อลิสต์) พร้อมคะแนน `vs-1.0.0`
  ที่คำนวณใหม่ทุกครั้งที่อ่าน
- **Chat เรียลไทม์** — REST (สร้าง/ประวัติ) + WebSocket (Socket.IO) persist-before-emit,
  read receipts, reconnect sync, rate limit
- **Ops** — canonical error format, request id, rate limiting (Throttler), quota, retention jobs, health check

---

## B. Tech Stack (ตามที่พบจริง)

| ชั้น | เทคโนโลยี |
|---|---|
| **Backend framework** | NestJS 10 (`@nestjs/common`, `core`, `platform-express`) |
| **ภาษา** | TypeScript 5.7 |
| **ORM / DB access** | Prisma 5.22 (`@prisma/client`) + raw parameterized SQL สำหรับ PostGIS |
| **Database** | PostgreSQL 16 + PostGIS (extension `postgis`, `citext`) |
| **Auth** | `@nestjs/jwt`, Argon2 (`argon2`), Google OAuth |
| **Realtime** | Socket.IO (`@nestjs/platform-socket.io`, `@nestjs/websockets`) namespace `/ws/chat` |
| **Object storage** | AWS SDK v3 (`@aws-sdk/client-s3`, `s3-request-presigner`) — S3/Cloudflare R2 |
| **Security / limits** | Helmet, `@nestjs/throttler`, ValidationPipe (whitelist), HTTPS enforcement |
| **Scheduling** | `@nestjs/schedule` (retention / cleanup jobs) |
| **API docs** | `@nestjs/swagger` (Swagger UI ที่ `/api/docs`, ไทยที่ `/api/docs/th`) |
| **Testing** | Jest 29 + ts-jest, Supertest, socket.io-client (integration/e2e กับ DB จริง) |
| **Frontend framework** | Next.js 14 (App Router), React 18 |
| **Data fetching** | TanStack Query 5, fetch wrapper เอง (`lib/api-client.ts`) พร้อม transparent refresh |
| **Styling / UI** | Tailwind CSS 3, `class-variance-authority`, `lucide-react`, GSAP |
| **Frontend realtime** | `socket.io-client` |

**API prefix:** ทุก REST endpoint อยู่ภายใต้ `/api` (เช่น `POST /api/auth/login`) — ตั้งค่าด้วย `setGlobalPrefix('api')`

---

## โครงสร้างโปรเจกต์

```
Condo Finder/
├── Backend/                     NestJS API (โมดูลตาม domain)
│   ├── src/
│   │   ├── modules/             auth, users, listings, images, search, spatial,
│   │   │                        map, favorites, comparison, chat, admin,
│   │   │                        quota, system, health, retention
│   │   ├── common/              config, prisma, auth guards, filters,
│   │   │                        interceptors, security, pagination, logging
│   │   ├── app.module.ts        ประกอบ modules + global guards
│   │   ├── main.ts              bootstrap (prefix /api, helmet, CORS, swagger)
│   │   └── e2e-flow.spec.ts     e2e cross-module flow
│   ├── prisma/                  schema.prisma, migrations, seed.ts
│   ├── .env.example
│   └── docker-compose.yml       PostGIS (image postgis/postgis:16-3.4, port 5433)
└── frontend/                    Next.js app
    ├── src/app/                 routes: login, register, search, map, listings,
    │                            agent, admin, favorites, comparisons, messages,
    │                            account, system
    ├── src/lib/                 api-client, api, types, chat-socket, auth-*
    ├── src/components/          listing-form, image-manager, nav-bar, ...
    └── .env.local.example       BACKEND_ORIGIN (สำหรับ Next rewrite)
```

---

## C. System Flow (ภาพรวมการทำงาน)

**อธิบายสั้น ๆ:** ผู้ใช้ (เบราว์เซอร์) เรียก Next.js frontend ซึ่งยิง REST ไปยัง `/api/*` (same-origin,
Next rewrite → backend) ทุก request วิ่งผ่านชั้น middleware (HTTPS enforce, Helmet, CORS, body limit 1MB)
แล้วผ่าน **guard 3 ชั้นตามลำดับ**: Throttler (rate limit) → JwtAuth (ตรวจ token, ยกเว้น `@Public`) →
Roles (ตรวจ `@Roles`) จากนั้น ValidationPipe ตรวจ payload ก่อนเข้าสู่ feature module
โดย module ส่วนใหญ่ทำงานผ่าน **Prisma** ยกเว้น spatial ที่ใช้ **raw PostGIS SQL** และ images ที่ออก
**presigned URL** ไป object storage ทุก error ถูกทำให้เป็นรูปแบบเดียวกันด้วย `GlobalExceptionFilter`
ส่วนแชทสดวิ่งผ่าน **Socket.IO gateway** (`/ws/chat`) แยกจาก REST

```mermaid
flowchart TD
    subgraph Client["ฝั่ง Client (เบราว์เซอร์)"]
        Web["Next.js Frontend<br/>(React + TanStack Query)"]
        WS["socket.io-client"]
    end

    subgraph Edge["NestJS App — prefix /api"]
        MW["Middleware<br/>HTTPS enforce · Helmet · CORS · Body limit 1MB"]
        G1["Guard 1: ThrottlerGuard<br/>(rate limit)"]
        G2["Guard 2: JwtAuthGuard<br/>(auth + @Public)"]
        G3["Guard 3: RolesGuard<br/>(@Roles)"]
        VP["ValidationPipe<br/>(whitelist, forbidNonWhitelisted)"]
        GEF["GlobalExceptionFilter<br/>(canonical error + requestId)"]
        Gateway["ChatGateway<br/>Socket.IO /ws/chat"]
    end

    subgraph Modules["Feature Modules"]
        Auth[Auth]
        Listings[Listings]
        Images[Images]
        Search["Search (deterministic)"]
        Spatial["Spatial (PostGIS raw SQL)"]
        Fav[Favorites]
        Cmp["Comparison + ValueScore"]
        Chat[Chat]
        Admin[Admin]
        System["System (info / out-of-scope)"]
    end

    subgraph Data["ชั้นข้อมูล"]
        DB[("PostgreSQL 16 + PostGIS")]
        OS[("Object Storage<br/>S3 / R2")]
    end

    Web -->|"HTTPS REST /api/*"| MW --> G1 --> G2 --> G3 --> VP --> Modules
    WS -->|"WSS (Bearer token)"| Gateway --> Chat
    Modules -->|Prisma| DB
    Spatial -->|"raw parameterized SQL (geography 4326)"| DB
    Images -->|"presigned PUT/GET"| OS
    Modules -->|"ทุก error"| GEF
```

---

## D. Database Schema (ER Diagram)

อ้างอิงจาก `Backend/prisma/schema.prisma` — คอลัมน์ `location` (geography Point,4326) ของ `Listing`
และ `TransitStation` จัดการผ่าน raw migration + DB trigger (sync จาก latitude/longitude) จึงไม่ปรากฏใน
Prisma model โดยตรง ความสัมพันธ์ทั้งหมดสะท้อนตาม relation/`@@unique`/`@@id` ที่ประกาศไว้จริง

```mermaid
erDiagram
    Account ||--o{ LinkedIdentity : "has (1..N)"
    Account ||--o{ RefreshToken : "has (1..N)"
    Account ||--o{ Listing : "agent lists (1..N)"
    Account ||--o{ Favorite : "saves (1..N)"
    Account ||--o{ ComparisonList : "owns (1..N)"

    Listing ||--o{ ListingImage : "has (1..N)"
    Listing ||--o{ ListingAmenity : "tagged (M..N join)"
    Amenity  ||--o{ ListingAmenity : "in (M..N join)"
    Listing ||--o{ Favorite : "referenced by"
    Listing ||--o{ ComparisonMember : "compared in"

    ComparisonList ||--o{ ComparisonMember : "contains (max 4)"

    Conversation ||--o{ ChatMessage : "has (1..N)"
    Conversation ||--o{ ChatRead : "read state per participant"

    Account {
        string id PK
        string email
        string emailLower UK "case-insensitive unique"
        string passwordHash "null if OAuth-only"
        enum   role "USER|AGENT|ADMIN"
        enum   status "ACTIVE|SUSPENDED|DELETION_PENDING"
        int    tokenVersion "bump to invalidate access tokens"
        datetime createdAt
    }
    LinkedIdentity {
        string id PK
        string accountId FK
        string provider "google"
        string providerId "google subject id"
    }
    RefreshToken {
        string id PK
        string accountId FK
        string familyId "token family"
        string tokenHash UK "hash only"
        enum   status "ACTIVE|ROTATED|REVOKED"
        string prevId "prev token in chain"
        datetime expiresAt "30d"
    }
    LoginAttempt {
        string id PK
        string emailLower
        bool   success
        string ip
        datetime createdAt
    }
    LinkChallenge {
        string id PK
        string challengeHash UK "SHA-256"
        string accountId
        string providerId
        datetime expiresAt "now + 10m"
        datetime consumedAt
    }
    Listing {
        string id PK
        string agentId FK
        string projectName
        string title
        string description
        string propertyType
        int    price "THB, 0..1e9"
        decimal areaSqm "10,2"
        float  pricePerSqm "maintained = price/area"
        int    bedrooms
        int    bathrooms
        int    floor "nullable"
        string address
        string district
        string subdistrict
        float  latitude
        float  longitude
        enum   status "DRAFT|PENDING_REVIEW|APPROVED|REJECTED|ARCHIVED"
        string rejectionReason "nullable"
        string approvedById "nullable"
        datetime approvedAt "nullable"
    }
    Amenity {
        string id PK
        string code UK
        string name
    }
    ListingAmenity {
        string listingId PK,FK
        string amenityId PK,FK
    }
    ListingImage {
        string id PK
        string listingId FK "null until bound"
        string objectKey UK
        string contentType "JPEG|PNG|WebP"
        int    sizeBytes "<= 5MB"
        bool   isPrimary
        enum   status "PENDING|BOUND|DELETE_QUEUED"
        datetime boundAt "nullable"
    }
    TransitStation {
        string id PK
        string name
        string line
        string stationType "BTS|MRT"
        float  latitude
        float  longitude
    }
    Favorite {
        string id PK
        string userId FK
        string listingId
        datetime createdAt
    }
    ComparisonList {
        string id PK
        string userId FK
        string name "1..100 chars"
        datetime createdAt
    }
    ComparisonMember {
        string comparisonListId PK,FK
        string listingId PK
        datetime createdAt
    }
    Conversation {
        string id PK
        string userId
        string agentId
        string listingId "nullable, unique(user,agent,listing)"
    }
    ChatMessage {
        string id PK
        string conversationId FK
        string senderId
        string body "1..2000 chars"
        datetime createdAt
    }
    ChatRead {
        string conversationId PK,FK
        string participantId PK
        datetime lastReadAt
    }
    SearchLog {
        string id PK
        string searchType
        json   filters "redacted"
        string query "<= 200 chars, nullable"
        int    totalResults
        int    durationMs
        string hashedAccountId "anonymized, nullable"
    }
    OperationalLog {
        string id PK
        string actorId "nullable"
        string targetId "nullable"
        string action
        string reason "nullable"
        json   metadata "nullable"
    }
    QuotaUsage {
        string id PK
        string resource UK "e.g. r2_storage_bytes"
        bigint usedValue
        bigint limitValue
    }
```

**หมายเหตุความสัมพันธ์ (ตามโค้ด):**
- `ListingAmenity` และ `ComparisonMember` เป็นตาราง join แบบ many-to-many (composite PK)
- `Favorite` มี `@@unique([userId, listingId])` → idempotent (กด favorite ซ้ำไม่สร้างซ้ำ)
- `Conversation` มี `@@unique([userId, agentId, listingId])` → หนึ่งบทสนทนาต่อ (user, agent, listing)
- `RefreshToken.tokenHash` unique และเก็บเป็น hash เท่านั้น; จัดกลุ่มด้วย `familyId` เพื่อ rotation/reuse detection
- ความสัมพันธ์ FK ที่ประกาศ `onDelete: Cascade` ได้แก่ LinkedIdentity, RefreshToken, Listing→(images, amenities),
  Favorite, ComparisonList→members, Conversation→(messages, reads)

---

## E. Sequence Diagrams (แยกตาม flow ที่พบจริง)

### E.1 Search & Value Score Flow (deterministic — ไม่มี AI)

การค้นหาใช้ตัวกรอง + text `contains` ผ่าน Prisma (เห็นเฉพาะ `APPROVED`) และการค้นหาเชิงพื้นที่ใช้ raw PostGIS
ส่วน Value Score เป็นสูตรถ่วงน้ำหนักคงที่ที่คำนวณตอนอ่านลิสต์เปรียบเทียบ ทุกการค้นหาถูกบันทึกลง `SearchLog`

```mermaid
sequenceDiagram
    autonumber
    actor U as User (Browser)
    participant FE as Next.js Frontend
    participant API as NestJS /api
    participant Search as SearchService / SpatialService
    participant DB as PostgreSQL + PostGIS

    U->>FE: กรอกตัวกรอง (ราคา, พื้นที่, amenities) / เลือกจุดบนแผนที่
    FE->>API: GET /api/search/listings?filters (หรือ /api/search/radius)
    API->>Search: validate ช่วงค่า (priceMin<=priceMax ฯลฯ)
    alt ช่วงค่าไม่ถูกต้อง
        Search-->>API: throw ValidationError
        API-->>FE: 422 {code, fieldErrors, requestId}
    else ถูกต้อง
        Search->>DB: query APPROVED (Prisma contains / PostGIS ST_DWithin)
        DB-->>Search: rows + total (cursor keyset)
        Search->>DB: บันทึก SearchLog (hashed accountId, filters ถูก redact)
        Search-->>API: {items[], nextCursor, total}
        API-->>FE: 200 ผลลัพธ์ + pagination
        FE-->>U: แสดงการ์ดประกาศ
    end

    Note over U,DB: การเปรียบเทียบ: GET /api/comparisons/:id คำนวณ Value Score (vs-1.0.0)<br/>price 40 + transit 30 + amenities 20 + completeness 10 — recompute ทุกครั้งที่อ่าน

    U->>FE: POST /api/system/nl-search หรือ /recommendations (ถ้าลองเรียก)
    FE->>API: (ความสามารถ AI)
    API-->>FE: 400 OUT_OF_SCOPE (ปฏิเสธเสมอโดยตั้งใจ)
```

### E.2 User Authentication Flow (Register / Login / Refresh Rotation)

JWT access (สั้น) + refresh token แบบ rotation ต่อ family (เก็บเป็น hash) frontend มี **transparent refresh**
แบบ single-flight เมื่อเจอ 401 error สำหรับล็อกอินเป็นแบบ generic เพื่อไม่เปิดเผยการมีอยู่ของบัญชี

```mermaid
sequenceDiagram
    autonumber
    actor U as User (Browser)
    participant FE as Frontend (api-client)
    participant API as NestJS /api
    participant Auth as AuthService / TokenService
    participant DB as PostgreSQL

    U->>FE: สมัคร {email, password}
    FE->>API: POST /api/auth/register
    API->>Auth: assertPolicy + hash (Argon2)
    alt อีเมลซ้ำ
        Auth->>DB: findUnique(emailLower) พบ
        Auth-->>API: throw Conflict
        API-->>FE: 409
    else ใหม่
        Auth->>DB: create Account (role=USER)
        API-->>FE: 201 {id, email, role}
    end

    U->>FE: ล็อกอิน {email, password}
    FE->>API: POST /api/auth/login
    API->>Auth: ตรวจ lockout + verify password
    alt ผิด / ถูกล็อก / บัญชีไม่ ACTIVE
        Auth->>DB: record LoginAttempt(success=false)
        Auth-->>API: throw Unauthorized (generic)
        API-->>FE: 401 "Invalid email or password"
    else สำเร็จ
        Auth->>DB: record success + สร้าง RefreshToken(familyId)
        Auth-->>API: {accessToken, refreshToken}
        API-->>FE: 200 → เก็บ token
    end

    Note over FE,API: เรียก API ที่ต้อง auth ด้วย Bearer accessToken

    FE->>API: request ใด ๆ (auth) → ได้ 401 (token หมดอายุ)
    FE->>API: POST /api/auth/refresh {refreshToken} (single-flight)
    API->>Auth: rotate + ตรวจ reuse
    alt token ACTIVE
        Auth->>DB: เดิม→ROTATED, ออกใบใหม่ใน family เดิม
        API-->>FE: 200 token ใหม่ → retry request เดิม 1 ครั้ง
    else ตรวจพบ reuse
        Auth->>DB: REVOKED ทั้ง family
        API-->>FE: 401 → clear tokens + logout
    end
```

### E.3 Agent Listing & Moderation Flow (รวมอัปโหลดรูปด้วย Presigned URL)

เอเจนต์สร้าง DRAFT → อัปโหลดรูปตรงไป storage ผ่าน presigned URL → submit (ต้องมีฟิลด์ครบ + รูป ≥1) →
แอดมิน approve/reject เฉพาะประกาศ `APPROVED` เท่านั้นที่ผู้ใช้ทั่วไปมองเห็น (อื่น ๆ ได้ 404)

```mermaid
sequenceDiagram
    autonumber
    actor Ag as Agent
    participant API as NestJS /api
    participant L as ListingsService
    participant Img as ImagesService
    participant OS as Object Storage (S3/R2)
    participant DB as PostgreSQL
    actor Ad as Admin

    Ag->>API: POST /api/listings {...}
    API->>L: create (status=DRAFT, resolve amenity codes)
    alt amenity code ไม่รู้จัก
        L-->>API: throw Validation
        API-->>Ag: 422 {fieldErrors.amenityCodes}
    else ok
        L->>DB: insert Listing (DRAFT)
        API-->>Ag: 201 {id}
    end

    Ag->>API: POST /api/listings/:id/images/presign {contentType}
    API->>Img: ตรวจ owner + quota + type + จำนวน (<=10)
    Img->>DB: create ListingImage(status=PENDING)
    Img-->>Ag: 200 {uploadUrl, objectKey}
    Ag->>OS: PUT ไฟล์รูปไปที่ uploadUrl โดยตรง
    OS-->>Ag: 200 OK
    Ag->>API: POST /api/listings/:id/images/confirm {imageId}
    API->>Img: HEAD object → ตรวจ type/size จริง
    alt object ไม่ผ่าน (missing/type/size)
        Img-->>API: throw Unprocessable
        API-->>Ag: 422 {fieldErrors}
    else ผ่าน
        Img->>DB: update status=BOUND, sizeBytes, boundAt
        API-->>Ag: 200 bound
    end

    Ag->>API: POST /api/listings/:id/submit
    API->>L: ตรวจฟิลด์บังคับ + รูป BOUND >=1
    alt ยังไม่พร้อม
        L-->>API: throw Unprocessable
        API-->>Ag: 422 {fieldErrors: title/price/.../images}
    else พร้อม
        L->>DB: status=PENDING_REVIEW
        API-->>Ag: 200
    end

    Ad->>API: POST /api/listings/:id/approve (หรือ /reject {reason})
    API->>L: ต้องเป็น PENDING_REVIEW เท่านั้น
    alt สถานะไม่ใช่ PENDING_REVIEW
        L-->>API: throw Conflict
        API-->>Ad: 409
    else
        L->>DB: APPROVED (+approvedBy/at) หรือ REJECTED (+reason)
        L->>DB: OperationalLog (LISTING_APPROVE / LISTING_REJECT)
        API-->>Ad: 200
    end

    Note over L,DB: ผู้ใช้ทั่วไป GET /api/listings/:id ที่ยังไม่ APPROVED → 404 (ไม่เปิดเผยการมีอยู่)
```

### E.4 Favorite & Compare Flow

รายการโปรดเป็น idempotent (unique userId+listingId) การเพิ่มสมาชิกลิสต์เปรียบเทียบจำกัด 4 รายการ/ลิสต์
และ 10 ลิสต์/ผู้ใช้ Value Score คำนวณตอนอ่านลิสต์เสมอ (รวมระยะสถานีขนส่งใกล้สุดจาก PostGIS)

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant API as NestJS /api
    participant Fav as FavoritesService
    participant Cmp as ComparisonService
    participant VS as ValueScoreService
    participant DB as PostgreSQL + PostGIS

    U->>API: POST /api/favorites {listingId}
    API->>Fav: upsert (unique userId+listingId)
    Fav->>DB: create ถ้ายังไม่มี
    API-->>U: 200 {created: true|false}

    U->>API: POST /api/comparisons {name}
    API->>Cmp: ตรวจ cap (<=10 ลิสต์/ผู้ใช้)
    alt เกิน cap
        Cmp-->>API: throw Unprocessable
        API-->>U: 422
    else
        Cmp->>DB: create ComparisonList
        API-->>U: 201 {id}
    end

    U->>API: POST /api/comparisons/:id/members {listingId}
    API->>Cmp: ตรวจ owner + มีอยู่แล้ว? + cap (<=4)
    alt มีอยู่แล้ว
        API-->>U: 200 {added: false}
    else เกิน 4
        API-->>U: 422 {members: limit reached}
    else เพิ่มได้
        Cmp->>DB: create ComparisonMember
        API-->>U: 200 {added: true}
    end

    U->>API: GET /api/comparisons/:id
    API->>Cmp: อ่านสมาชิก + include images/amenities
    Cmp->>DB: PostGIS หาระยะสถานีใกล้สุดต่อ listing
    Cmp->>VS: compute(price, area, amenities, transit, completeness)
    VS-->>Cmp: {score 0..100, subScores, weights, formulaVersion vs-1.0.0}
    API-->>U: 200 {members[].valueScore}
```

### E.5 Chat Flow (User ↔ Agent, realtime)

REST สร้างบทสนทนา/อ่านประวัติ + WebSocket (Socket.IO `/ws/chat`) สำหรับข้อความสด
gateway **persist ก่อน emit** เสมอ, มี read receipt และ reconnect sync; ปิด socket ภายใน 60s เมื่อ token หมดอายุ

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant API as NestJS /api
    participant GW as ChatGateway (Socket.IO /ws/chat)
    participant Chat as ChatService
    participant DB as PostgreSQL
    actor Ag as Agent

    U->>API: POST /api/conversations {listingId}
    API->>Chat: หา agent จาก listing (ต้อง APPROVED)
    alt listing ไม่พบ/ไม่ APPROVED
        Chat-->>API: throw NotFound
        API-->>U: 404
    else เจ้าของ listing เอง
        Chat-->>API: throw Unprocessable
        API-->>U: 422
    else ok
        Chat->>DB: upsert Conversation (unique user+agent+listing)
        API-->>U: 201 {conversationId, agentId}
    end

    U->>GW: connect (auth: Bearer token) แล้ว emit "join"
    Ag->>GW: connect + join ห้องเดียวกัน
    alt token หาย/ไม่ถูกต้อง
        GW-->>U: emit "auth_error" + disconnect
    end

    U->>GW: emit "send" {conversationId, body}
    GW->>Chat: ตรวจ participant + length(1..2000) + rate limit(30/min)
    alt ไม่ผ่าน (เกิน rate / body ผิด / ไม่ใช่ participant)
        Chat-->>GW: throw AppError
        GW-->>U: ack {ok:false, error{code}}
    else ผ่าน
        Chat->>DB: insert ChatMessage (persist ก่อน)
        GW-->>Ag: emit "message" (broadcast ในห้อง)
        GW-->>U: ack {ok:true, message}
    end

    Ag->>API: GET /api/conversations/:id/messages (ประวัติ, cursor)
    API->>DB: อ่านเรียง createdAt desc, id
    API-->>Ag: 200 {items[], nextCursor}

    Ag->>GW: emit "read" → upsert ChatRead(lastReadAt)
    GW-->>U: emit "read" {participantId, at}

    Note over GW: เมื่อ token ใกล้หมดอายุ → emit "reauth_required" แล้วปิด socket ภายใน 60s
```

---

## F. Getting Started

### Prerequisites

- **Node.js** 18+ (แนะนำ 20+) และ npm
- **Docker** + Docker Compose (สำหรับ PostgreSQL + PostGIS)

### 1) เปิดฐานข้อมูล PostGIS

```bash
cd Backend
docker compose up -d          # postgis/postgis:16-3.4 บน host port 5433
```

### 2) ตั้งค่า Environment (Backend)

คัดลอก `.env.example` เป็น `.env` แล้วปรับค่า:

```bash
cp .env.example .env
```

| ตัวแปร | ค่าเริ่มต้น / ตัวอย่าง | คำอธิบาย |
|---|---|---|
| `NODE_ENV` | `development` | โหมดการทำงาน (`test` จะผ่อน rate limit ในการทดสอบ) |
| `PORT` | `3000` | พอร์ต backend |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/condo_finder?schema=public` | **หมายเหตุ:** compose ใช้พอร์ต **5433**; ปรับ URL ให้ตรง |
| `JWT_ACCESS_SECRET` | `change-me-access-secret` | secret ของ access token |
| `JWT_REFRESH_SECRET` | `change-me-refresh-secret` | secret ของ refresh token |
| `JWT_ACCESS_TTL` | `15m` | อายุ access token |
| `JWT_REFRESH_TTL` | `30d` | อายุ refresh token |
| `CORS_ORIGINS` | `http://localhost:5173` | allowlist ของ origin (คั่นด้วย comma) |
| `BODY_LIMIT_BYTES` | `1048576` | จำกัด JSON body (1MB) |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` / `_CALLBACK_URL` | (ว่าง) | Google OAuth (ถ้าใช้) |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | (ว่าง) | credential object storage |
| `R2_BUCKET` | `condo-finder` | ชื่อ bucket |
| `R2_ENDPOINT` / `R2_PUBLIC_BASE_URL` | (ว่าง) | endpoint / public base ของ storage |
| `R2_STORAGE_LIMIT_BYTES` | `1073741824` | โควตาพื้นที่จัดเก็บ (1GB) |
| `RATE_LIMIT_AUTH_PER_MIN` | `10` | rate limit กลุ่ม auth |
| `RATE_LIMIT_SEARCH_PER_MIN` | `60` | rate limit กลุ่ม search |
| `RATE_LIMIT_MUTATION_PER_MIN` | `30` | rate limit การเขียนข้อมูล |
| `RATE_LIMIT_CHAT_PER_MIN` | `30` | rate limit ข้อความแชท |

> ค่าใน `.env.example` ตั้ง `DATABASE_URL` ไว้ที่พอร์ต 5432 แต่ `docker-compose.yml` map เป็น **5433**
> ให้แก้พอร์ตใน `DATABASE_URL` เป็น 5433 เมื่อใช้ compose ที่ให้มา

### 3) ติดตั้ง + เตรียมฐานข้อมูล + รัน backend

```bash
cd Backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed            # (ทางเลือก) โหลดข้อมูลตัวอย่าง
npm run start:dev             # http://localhost:3000  (Swagger: /api/docs , ไทย: /api/docs/th)
```

### 4) ตั้งค่า + รัน frontend (อีก terminal)

```bash
cd frontend
cp .env.local.example .env.local   # ตั้ง BACKEND_ORIGIN=http://localhost:3000
npm install
npm run dev                        # http://localhost:3001
```

> Frontend เรียก backend แบบ same-origin `/api/*` ผ่าน Next.js rewrite (ตั้งใน `next.config.mjs`)
> ส่วนแชทเชื่อมตรงไปที่ Socket.IO gateway — ตั้งค่า `NEXT_PUBLIC_WS_URL` (ค่าเริ่มต้น `http://localhost:3000`)

### 5) การทดสอบ (Backend)

```bash
cd Backend
npx jest --runInBand          # unit + integration + e2e (ต้องมี DB รันอยู่)
```

> integration/e2e specs จะ **probe การเชื่อมต่อ DB ก่อน** — ถ้าเชื่อมไม่ได้จะ **skip** แทนที่จะล้มเหลว
> ดังนั้นต้องเปิด `docker compose up -d` และรัน migration ก่อนเพื่อให้ทดสอบจริง

---

## สรุป API Endpoints (ภายใต้ `/api`)

| โมดูล | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · Google OAuth (`/auth/google`, `/auth/google/callback`) |
| Users | `GET /users/me` · `PATCH /users/me` · `PATCH /users/me/password` · `DELETE /users/me/google` |
| Listings | `POST /listings` · `GET /listings/mine` · `GET /listings/mine/:id` · `PATCH /listings/:id` · submit/approve/reject/archive · `GET /listings/:id` |
| Images | `POST /listings/:id/images/presign` · `.../confirm` · `GET .../:imageId/url` · `DELETE .../:imageId` |
| Search | `GET /search/listings` (ตัวกรอง + cursor pagination) |
| Spatial | `GET /search/radius` · `GET /search/nearest-transit` |
| Map | `GET /map` |
| Favorites | `POST /favorites` · `GET /favorites` · `DELETE /favorites/:listingId` |
| Comparison | `POST /comparisons` · `GET /comparisons` · `GET /comparisons/:id` · `POST /comparisons/:id/members` |
| Chat | `POST /conversations` · `GET /conversations/:id/messages` · `POST /conversations/:id/messages` · `GET /conversations/:id/sync` · WebSocket `/ws/chat` |
| Admin | `GET /admin/accounts` · `GET /admin/listings` · `POST /admin/accounts/:id/suspend` · `.../restore` · moderation |
| System | `GET /system/info` · `POST /system/nl-search` *(400 OUT_OF_SCOPE)* · `POST /system/recommendations` *(400 OUT_OF_SCOPE)* |
| Health | `GET /health` |

> **รูปแบบ error (canonical):** `{ code, message, fieldErrors, requestId, timestamp }` ผ่าน `GlobalExceptionFilter`
> และทุก response มี header `X-API-Version`
>
> **ลำดับ Guard** (ตาม `app.module.ts`): `JwtAuthGuard` → `AppThrottlerGuard` → `RolesGuard`
> โดย `@Public()` ยกเว้นการตรวจ auth และ `@Roles()` กำหนดบทบาทที่เข้าถึงได้
