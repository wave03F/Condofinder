# Condo Finder

A full-stack condo/real-estate search platform (portfolio/demo) built around **deterministic**
behavior. It covers registration/authentication, agent listing creation and admin moderation,
filter-based and spatial search (PostGIS), favorites, comparison with a formula-based, auditable
**Value Score**, and real-time chat between users and agents.

> **Important — this system does NOT use AI/LLM.**
> All search and scoring are **deterministic** (text matching + fixed weighted formula).
> AI capabilities are explicitly declared out-of-scope in the code:
> `POST /api/system/nl-search` and `POST /api/system/recommendations` always return `400 OUT_OF_SCOPE`
> (see `Backend/src/modules/system/system.controller.ts`).

---

## A. Project Overview

**Condo Finder** consists of a backend (NestJS API) and a frontend (Next.js) in separate folders.
The frontend calls the backend same-origin via `/api/*` (a Next.js rewrite → no CORS in the browser).
Chat connects directly to a Socket.IO gateway on the `/ws/chat` namespace.

### Core Features (as found in the code)

- **Authentication** — email + password sign-up/login (Argon2), JWT access + refresh tokens with
  **per-family rotation + reuse detection**, lockout on repeated failed logins, Google OAuth + account linking.
- **Roles (RBAC)** — `USER`, `AGENT`, `ADMIN` enforced via `RolesGuard`.
- **Listings + Moderation** — agents create/edit listings; state machine
  `DRAFT → PENDING_REVIEW → APPROVED/REJECTED → ARCHIVED`; admins approve/reject with an operational log.
- **Images via Presigned URLs** — direct upload to object storage (S3/R2), verified with HEAD,
  with type/size/count limits.
- **Search (deterministic)** — structured filters + text `contains` (no AI), cursor pagination.
- **Spatial (PostGIS)** — radius search (`ST_DWithin`) and nearest-transit lookup (`<->` / `ST_Distance`)
  using raw parameterized SQL.
- **Favorites** — idempotent saved listings.
- **Comparison + Value Score** — compare listings (up to 4 per list) with a `vs-1.0.0` score
  recomputed on every read.
- **Real-time Chat** — REST (create/history) + WebSocket (Socket.IO) persist-before-emit,
  read receipts, reconnect sync, rate limiting.
- **Ops** — canonical error format, request id, rate limiting (Throttler), quota, retention jobs, health check.

---

## B. Tech Stack (as found)

| Layer | Technology |
|---|---|
| **Backend framework** | NestJS 10 (`@nestjs/common`, `core`, `platform-express`) |
| **Language** | TypeScript 5.7 |
| **ORM / DB access** | Prisma 5.22 (`@prisma/client`) + raw parameterized SQL for PostGIS |
| **Database** | PostgreSQL 16 + PostGIS (extensions `postgis`, `citext`) |
| **Auth** | `@nestjs/jwt`, Argon2 (`argon2`), Google OAuth |
| **Realtime** | Socket.IO (`@nestjs/platform-socket.io`, `@nestjs/websockets`) namespace `/ws/chat` |
| **Object storage** | AWS SDK v3 (`@aws-sdk/client-s3`, `s3-request-presigner`) — S3/Cloudflare R2 |
| **Security / limits** | Helmet, `@nestjs/throttler`, ValidationPipe (whitelist), HTTPS enforcement |
| **Scheduling** | `@nestjs/schedule` (retention / cleanup jobs) |
| **API docs** | `@nestjs/swagger` (Swagger UI at `/api/docs`, Thai at `/api/docs/th`) |
| **Testing** | Jest 29 + ts-jest, Supertest, socket.io-client (integration/e2e against a real DB) |
| **Frontend framework** | Next.js 14 (App Router), React 18 |
| **Data fetching** | TanStack Query 5, custom fetch wrapper (`lib/api-client.ts`) with transparent refresh |
| **Styling / UI** | Tailwind CSS 3, `class-variance-authority`, `lucide-react`, GSAP |
| **Frontend realtime** | `socket.io-client` |

**API prefix:** every REST endpoint lives under `/api` (e.g. `POST /api/auth/login`) — configured via `setGlobalPrefix('api')`.

---

## Project Structure

```
Condo Finder/
├── Backend/                     NestJS API (domain modules)
│   ├── src/
│   │   ├── modules/             auth, users, listings, images, search, spatial,
│   │   │                        map, favorites, comparison, chat, admin,
│   │   │                        quota, system, health, retention
│   │   ├── common/              config, prisma, auth guards, filters,
│   │   │                        interceptors, security, pagination, logging
│   │   ├── app.module.ts        wires modules + global guards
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
    └── .env.local.example       BACKEND_ORIGIN (for the Next rewrite)
```

---

## C. System Flow (high-level)

**In short:** the user (browser) hits the Next.js frontend, which issues REST calls to `/api/*`
(same-origin; a Next rewrite proxies to the backend). Every request passes through a middleware layer
(HTTPS enforce, Helmet, CORS, 1MB body limit), then through **three guards in order**:
Throttler (rate limit) → JwtAuth (token check, except `@Public`) → Roles (checks `@Roles`).
Next, the ValidationPipe validates the payload before entering a feature module. Most modules use
**Prisma**, except spatial which uses **raw PostGIS SQL**, and images which issue **presigned URLs**
to object storage. All errors are normalized by `GlobalExceptionFilter`. Live chat runs over a separate
**Socket.IO gateway** (`/ws/chat`).

```mermaid
flowchart TD
    subgraph Client["Client (Browser)"]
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

    subgraph Data["Data Layer"]
        DB[("PostgreSQL 16 + PostGIS")]
        OS[("Object Storage<br/>S3 / R2")]
    end

    Web -->|"HTTPS REST /api/*"| MW --> G1 --> G2 --> G3 --> VP --> Modules
    WS -->|"WSS (Bearer token)"| Gateway --> Chat
    Modules -->|Prisma| DB
    Spatial -->|"raw parameterized SQL (geography 4326)"| DB
    Images -->|"presigned PUT/GET"| OS
    Modules -->|"all errors"| GEF
```

---

## D. Database Schema (ER Diagram)

Based on `Backend/prisma/schema.prisma`. The `location` column (geography Point,4326) on `Listing`
and `TransitStation` is managed via raw migrations + a DB trigger (synced from latitude/longitude),
so it does not appear directly in the Prisma models. All relationships reflect the actual
relation/`@@unique`/`@@id` declarations.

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

**Relationship notes (per the code):**
- `ListingAmenity` and `ComparisonMember` are many-to-many join tables (composite PK).
- `Favorite` has `@@unique([userId, listingId])` → idempotent (favoriting again does not create a duplicate).
- `Conversation` has `@@unique([userId, agentId, listingId])` → one conversation per (user, agent, listing).
- `RefreshToken.tokenHash` is unique and stored as a hash only; grouped by `familyId` for rotation/reuse detection.
- FK relations declared `onDelete: Cascade`: LinkedIdentity, RefreshToken, Listing→(images, amenities),
  Favorite, ComparisonList→members, Conversation→(messages, reads).

---

## E. Sequence Diagrams (per actual flows)

### E.1 Search & Value Score Flow (deterministic — no AI)

Search uses filters + text `contains` via Prisma (only `APPROVED` listings are visible), and spatial
search uses raw PostGIS. The Value Score is a fixed weighted formula computed when a comparison list is
read. Every search is recorded to `SearchLog`.

```mermaid
sequenceDiagram
    autonumber
    actor U as User (Browser)
    participant FE as Next.js Frontend
    participant API as NestJS /api
    participant Search as SearchService / SpatialService
    participant DB as PostgreSQL + PostGIS

    U->>FE: Enter filters (price, area, amenities) / pick a point on the map
    FE->>API: GET /api/search/listings?filters (or /api/search/radius)
    API->>Search: validate ranges (priceMin<=priceMax, etc.)
    alt invalid range
        Search-->>API: throw ValidationError
        API-->>FE: 422 {code, fieldErrors, requestId}
    else valid
        Search->>DB: query APPROVED (Prisma contains / PostGIS ST_DWithin)
        DB-->>Search: rows + total (cursor keyset)
        Search->>DB: write SearchLog (hashed accountId, redacted filters)
        Search-->>API: {items[], nextCursor, total}
        API-->>FE: 200 results + pagination
        FE-->>U: render listing cards
    end

    Note over U,DB: Comparison: GET /api/comparisons/:id computes the Value Score (vs-1.0.0)<br/>price 40 + transit 30 + amenities 20 + completeness 10 — recomputed on every read

    U->>FE: POST /api/system/nl-search or /recommendations (if attempted)
    FE->>API: (AI capability)
    API-->>FE: 400 OUT_OF_SCOPE (always rejected by design)
```

### E.2 User Authentication Flow (Register / Login / Refresh Rotation)

JWT access (short-lived) + refresh token with per-family rotation (stored as a hash). The frontend has a
**transparent refresh** that is single-flight on 401. Login errors are generic so account existence is not revealed.

```mermaid
sequenceDiagram
    autonumber
    actor U as User (Browser)
    participant FE as Frontend (api-client)
    participant API as NestJS /api
    participant Auth as AuthService / TokenService
    participant DB as PostgreSQL

    U->>FE: Register {email, password}
    FE->>API: POST /api/auth/register
    API->>Auth: assertPolicy + hash (Argon2)
    alt email already exists
        Auth->>DB: findUnique(emailLower) found
        Auth-->>API: throw Conflict
        API-->>FE: 409
    else new
        Auth->>DB: create Account (role=USER)
        API-->>FE: 201 {id, email, role}
    end

    U->>FE: Login {email, password}
    FE->>API: POST /api/auth/login
    API->>Auth: check lockout + verify password
    alt wrong / locked out / account not ACTIVE
        Auth->>DB: record LoginAttempt(success=false)
        Auth-->>API: throw Unauthorized (generic)
        API-->>FE: 401 "Invalid email or password"
    else success
        Auth->>DB: record success + create RefreshToken(familyId)
        Auth-->>API: {accessToken, refreshToken}
        API-->>FE: 200 → store tokens
    end

    Note over FE,API: Authenticated calls use the Bearer accessToken

    FE->>API: any authenticated request → 401 (token expired)
    FE->>API: POST /api/auth/refresh {refreshToken} (single-flight)
    API->>Auth: rotate + reuse check
    alt token ACTIVE
        Auth->>DB: old→ROTATED, issue new token in same family
        API-->>FE: 200 new tokens → retry original request once
    else reuse detected
        Auth->>DB: REVOKE the whole family
        API-->>FE: 401 → clear tokens + logout
    end
```

### E.3 Agent Listing & Moderation Flow (incl. Presigned URL upload)

An agent creates a DRAFT → uploads images directly to storage via presigned URLs → submits (requires all
mandatory fields + ≥1 image) → an admin approves/rejects. Only `APPROVED` listings are visible to regular
users (others return 404).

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
    alt unknown amenity code
        L-->>API: throw Validation
        API-->>Ag: 422 {fieldErrors.amenityCodes}
    else ok
        L->>DB: insert Listing (DRAFT)
        API-->>Ag: 201 {id}
    end

    Ag->>API: POST /api/listings/:id/images/presign {contentType}
    API->>Img: check owner + quota + type + count (<=10)
    Img->>DB: create ListingImage(status=PENDING)
    Img-->>Ag: 200 {uploadUrl, objectKey}
    Ag->>OS: PUT the image file directly to uploadUrl
    OS-->>Ag: 200 OK
    Ag->>API: POST /api/listings/:id/images/confirm {imageId}
    API->>Img: HEAD object → verify real type/size
    alt object fails (missing/type/size)
        Img-->>API: throw Unprocessable
        API-->>Ag: 422 {fieldErrors}
    else ok
        Img->>DB: update status=BOUND, sizeBytes, boundAt
        API-->>Ag: 200 bound
    end

    Ag->>API: POST /api/listings/:id/submit
    API->>L: validate mandatory fields + BOUND images >=1
    alt not ready
        L-->>API: throw Unprocessable
        API-->>Ag: 422 {fieldErrors: title/price/.../images}
    else ready
        L->>DB: status=PENDING_REVIEW
        API-->>Ag: 200
    end

    Ad->>API: POST /api/listings/:id/approve (or /reject {reason})
    API->>L: must be PENDING_REVIEW
    alt status is not PENDING_REVIEW
        L-->>API: throw Conflict
        API-->>Ad: 409
    else
        L->>DB: APPROVED (+approvedBy/at) or REJECTED (+reason)
        L->>DB: OperationalLog (LISTING_APPROVE / LISTING_REJECT)
        API-->>Ad: 200
    end

    Note over L,DB: Regular users calling GET /api/listings/:id on a non-APPROVED listing → 404 (existence not revealed)
```

### E.4 Favorite & Compare Flow

Favorites are idempotent (unique userId+listingId). Adding comparison members is capped at 4 per list and
10 lists per user. The Value Score is always computed on read (including nearest-transit distance from PostGIS).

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
    Fav->>DB: create if not present
    API-->>U: 200 {created: true|false}

    U->>API: POST /api/comparisons {name}
    API->>Cmp: check cap (<=10 lists/user)
    alt over cap
        Cmp-->>API: throw Unprocessable
        API-->>U: 422
    else
        Cmp->>DB: create ComparisonList
        API-->>U: 201 {id}
    end

    U->>API: POST /api/comparisons/:id/members {listingId}
    API->>Cmp: check owner + already present? + cap (<=4)
    alt already present
        API-->>U: 200 {added: false}
    else over 4
        API-->>U: 422 {members: limit reached}
    else can add
        Cmp->>DB: create ComparisonMember
        API-->>U: 200 {added: true}
    end

    U->>API: GET /api/comparisons/:id
    API->>Cmp: read members + include images/amenities
    Cmp->>DB: PostGIS nearest-transit distance per listing
    Cmp->>VS: compute(price, area, amenities, transit, completeness)
    VS-->>Cmp: {score 0..100, subScores, weights, formulaVersion vs-1.0.0}
    API-->>U: 200 {members[].valueScore}
```

### E.5 Chat Flow (User ↔ Agent, realtime)

REST creates conversations / reads history; WebSocket (Socket.IO `/ws/chat`) carries live messages.
The gateway always **persists before emitting**, supports read receipts and reconnect sync, and closes
the socket within 60s of token expiry.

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
    API->>Chat: find agent from listing (must be APPROVED)
    alt listing not found / not APPROVED
        Chat-->>API: throw NotFound
        API-->>U: 404
    else user is the listing owner
        Chat-->>API: throw Unprocessable
        API-->>U: 422
    else ok
        Chat->>DB: upsert Conversation (unique user+agent+listing)
        API-->>U: 201 {conversationId, agentId}
    end

    U->>GW: connect (auth: Bearer token) then emit "join"
    Ag->>GW: connect + join the same room
    alt missing / invalid token
        GW-->>U: emit "auth_error" + disconnect
    end

    U->>GW: emit "send" {conversationId, body}
    GW->>Chat: check participant + length(1..2000) + rate limit(30/min)
    alt fails (over rate / bad body / not a participant)
        Chat-->>GW: throw AppError
        GW-->>U: ack {ok:false, error{code}}
    else ok
        Chat->>DB: insert ChatMessage (persist first)
        GW-->>Ag: emit "message" (broadcast in room)
        GW-->>U: ack {ok:true, message}
    end

    Ag->>API: GET /api/conversations/:id/messages (history, cursor)
    API->>DB: read ordered by createdAt desc, id
    API-->>Ag: 200 {items[], nextCursor}

    Ag->>GW: emit "read" → upsert ChatRead(lastReadAt)
    GW-->>U: emit "read" {participantId, at}

    Note over GW: Near token expiry → emit "reauth_required", then disconnect within 60s
```

---

## F. Getting Started

### Prerequisites

- **Node.js** 18+ (20+ recommended) and npm
- **Docker** + Docker Compose (for PostgreSQL + PostGIS)

### 1) Start the PostGIS database

```bash
cd Backend
docker compose up -d          # PostGIS (host port 5433) + MinIO (S3 API :9000, console :9001)
```

### 2) Configure the environment (Backend)

Copy `.env.example` to `.env` and adjust the values:

```bash
cp .env.example .env
```

| Variable | Default / Example | Description |
|---|---|---|
| `NODE_ENV` | `development` | run mode (`test` relaxes rate limits during tests) |
| `PORT` | `3000` | backend port |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/condo_finder?schema=public` | compose maps PostGIS to host port **5433** |
| `JWT_ACCESS_SECRET` | `change-me-access-secret` | access-token secret |
| `JWT_REFRESH_SECRET` | `change-me-refresh-secret` | refresh-token secret |
| `JWT_ACCESS_TTL` | `15m` | access-token lifetime |
| `JWT_REFRESH_TTL` | `30d` | refresh-token lifetime |
| `CORS_ORIGINS` | `http://localhost:5173` | origin allowlist (comma-separated) |
| `BODY_LIMIT_BYTES` | `1048576` | JSON body limit (1MB) |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` / `_CALLBACK_URL` | (empty) | Google OAuth (if used) |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | (MinIO: `minioadmin`) | object storage credentials |
| `R2_BUCKET` | `condo-finder` | bucket name (auto-created by the MinIO init container) |
| `R2_ENDPOINT` / `R2_PUBLIC_BASE_URL` | `http://localhost:9000` / (empty) | S3 endpoint / public base |
| `S3_REGION` / `S3_FORCE_PATH_STYLE` | `us-east-1` / `true` (MinIO) | S3 client tuning (R2: `auto`/`false`) |
| `R2_STORAGE_LIMIT_BYTES` | `1073741824` | storage quota (1GB) |
| `RATE_LIMIT_AUTH_PER_MIN` | `10` | rate limit for the auth group |
| `RATE_LIMIT_SEARCH_PER_MIN` | `60` | rate limit for the search group |
| `RATE_LIMIT_MUTATION_PER_MIN` | `30` | rate limit for writes |
| `RATE_LIMIT_CHAT_PER_MIN` | `30` | rate limit for chat messages |

> `.env.example` and `docker-compose.yml` both use port **5433** for the PostGIS container.

### 3) Install, prepare the database, and run the backend

```bash
cd Backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed            # (optional) load sample data
npm run start:dev             # http://localhost:3000  (Swagger: /api/docs , Thai: /api/docs/th)
```

### 4) Configure and run the frontend (another terminal)

```bash
cd frontend
cp .env.local.example .env.local   # set BACKEND_ORIGIN=http://localhost:3000
npm install
npm run dev                        # http://localhost:3001
```

> The frontend calls the backend same-origin via `/api/*` through the Next.js rewrite (see `next.config.mjs`).
> Chat connects directly to the Socket.IO gateway — configure `NEXT_PUBLIC_WS_URL` (default `http://localhost:3000`).

### 5) Testing (Backend)

```bash
cd Backend
npx jest --runInBand          # unit + integration + e2e (requires a running DB)
```

> integration/e2e specs **probe the DB connection first** — if it is unreachable they **skip** rather than fail.
> So start `docker compose up -d` and run migrations first to actually exercise the tests.

---

## API Endpoints Summary (under `/api`)

| Module | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · Google OAuth (`POST /auth/google` · `POST /auth/google/link/confirm`) |
| Users | `GET /users/me` · `PATCH /users/me` · `PATCH /users/me/password` · `DELETE /users/me/google` |
| Listings | `POST /listings` · `GET /listings/mine` · `GET /listings/mine/:id` · `PATCH /listings/:id` · submit/approve/reject/archive · `GET /listings/:id` |
| Images | `POST /listings/:id/images/presign` · `.../confirm` · `GET .../:imageId/url` · `DELETE .../:imageId` |
| Search | `GET /search/listings` (filters + cursor pagination) |
| Spatial | `GET /search/radius` · `GET /search/nearest-transit` |
| Map | `GET /map` |
| Favorites | `POST /favorites` · `GET /favorites` · `DELETE /favorites/:listingId` |
| Comparison | `POST /comparisons` · `GET /comparisons` · `GET /comparisons/:id` · `POST /comparisons/:id/members` |
| Chat | `POST /conversations` · `GET /conversations/:id/messages` · `POST /conversations/:id/messages` · `GET /conversations/:id/sync` · WebSocket `/ws/chat` |
| Admin | `GET /admin/accounts` · `GET /admin/listings` · `POST /admin/accounts/:id/suspend` · `.../restore` · moderation |
| System | `GET /system/info` · `POST /system/nl-search` *(400 OUT_OF_SCOPE)* · `POST /system/recommendations` *(400 OUT_OF_SCOPE)* |
| Health | `GET /health` |

> **Canonical error format:** `{ code, message, fieldErrors, requestId, timestamp }` via `GlobalExceptionFilter`,
> and every response carries an `X-API-Version` header.
>
> **Guard order** (per `app.module.ts`): `JwtAuthGuard` → `AppThrottlerGuard` → `RolesGuard`.
> `@Public()` bypasses the auth check and `@Roles()` restricts access by role.
