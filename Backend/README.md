# Condo Finder Backend

> A portfolio/demo real-estate search backend — structured, spatial, and real-time — built with NestJS, PostgreSQL + PostGIS, and Cloudflare R2. **No AI/LLM**: search and scoring are deterministic and versioned.

[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![PostGIS](https://img.shields.io/badge/PostGIS-spatial-4169E1)](https://postgis.net/)
[![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Tests](https://img.shields.io/badge/tests-165%20passing-brightgreen)](#testing)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](#license)

Condo Finder Backend powers a condominium marketplace: users search listings by
text, filters, radius, and nearest transit station; agents publish listings that
admins moderate; users favorite listings, build comparison lists with a
deterministic value score, and chat with agents in real time. It is designed to
run within free-tier limits (a "Zero Cost Budget") for demonstration — **not a
production SLA service**.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Database Schema (ER Diagram)](#database-schema-er-diagram)
- [System Flows (Sequence Diagrams)](#system-flows-sequence-diagrams)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Configuration](#configuration)
  - [Run](#run)
- [Testing](#testing)
- [API Documentation (Swagger)](#api-documentation-swagger)
- [API Overview](#api-overview)
- [Project Structure](#project-structure)
- [Deployment](#deployment)
- [Security & Dependencies](#security--dependencies)
- [Scope & Non-Goals](#scope--non-goals)
- [License](#license)

---

## Features

- **Authentication & sessions** — email/password (argon2id), short-lived JWT
  access tokens + rotating refresh tokens with reuse detection, and Google OAuth
  with secure account linking.
- **Role-based access** — `user`, `agent`, and `admin` roles with ownership
  checks on every resource.
- **Listing lifecycle** — draft → pending review → approved/rejected → archived,
  with admin moderation and an audit trail.
- **Image uploads** — presigned upload/download URLs to Cloudflare R2 (S3-
  compatible); file bytes never pass through the API.
- **Deterministic search** — case-insensitive text search, structured filters,
  amenity ALL/ANY matching, sorting, and opaque cursor pagination.
- **Spatial search (PostGIS)** — radius search and nearest-transit search using
  raw, parameterized SQL over `geography(Point, 4326)` with GiST indexes.
- **Map data** — bounds-scoped pins with server-side grid clustering when the
  result set is large.
- **Favorites & comparisons** — user-scoped favorites and comparison lists with a
  versioned, reproducible **Value Score** (price / transit / amenities /
  completeness).
- **Real-time chat** — WebSocket gateway (socket.io) with authenticated
  connections plus REST history, read receipts, and reconnect sync.
- **Admin tools** — account/listing management, suspend/restore, role changes,
  dashboard statistics, and trends.
- **Operational guardrails** — per-bucket rate limiting, security headers, CORS
  allowlist, storage quota enforcement, and scheduled data-retention cleanup.

## Tech Stack

| Layer            | Technology |
|------------------|------------|
| Runtime          | Node.js LTS, TypeScript 5.7 |
| Framework        | NestJS 10 (REST + WebSockets) |
| Database         | PostgreSQL 16 + PostGIS |
| ORM / migrations | Prisma 5 (raw parameterized SQL for spatial queries) |
| Object storage   | Cloudflare R2 via AWS SDK v3 (`@aws-sdk/client-s3`) |
| Realtime         | socket.io (`@nestjs/platform-socket.io`) |
| Auth             | `@nestjs/jwt`, argon2, Google OAuth |
| Validation       | class-validator / class-transformer |
| Rate limiting    | `@nestjs/throttler` |
| Scheduling       | `@nestjs/schedule` |
| Security headers | helmet |
| Testing          | Jest + Supertest + socket.io-client |

## Architecture

The application is organized into feature modules under `src/modules`, with
shared concerns (config, Prisma, error handling, pagination, auth guards,
logging, throttling, security) under `src/common`.

```
Client ──HTTPS──▶ REST API  ─┐
Client ──WSS───▶ WebSocket ──┤   NestJS (global guards: Throttler → JWT → Roles)
                             │     ├─ Prisma ──────▶ PostgreSQL + PostGIS
                             │     ├─ raw SQL ─────▶ (spatial queries)
                             └─────┴─ AWS SDK ─────▶ Cloudflare R2 (presigned URLs)
```

Feature modules: `auth`, `users`, `listings`, `images`, `search`, `spatial`,
`map`, `favorites`, `comparison`, `chat`, `admin`, `system`, `health`, `quota`,
`retention`.

Key design decisions:

- **Prisma for general access, raw parameterized SQL for spatial.** All spatial
  queries use bound parameters via Prisma tagged templates — never string
  interpolation.
- **PostGIS geography columns** are maintained by a DB trigger that syncs
  `location` from `latitude`/`longitude` and validates WGS84 ranges.
- **Deterministic Value Score** with a published formula version and weights,
  exposed via `GET /api/system/info`.

## Database Schema (ER Diagram)

The data model below is generated from `prisma/schema.prisma`. General access
goes through Prisma; spatial queries use raw parameterized SQL over PostGIS
`geography(Point, 4326)` columns (shown here as the mirrored
`latitude`/`longitude` fields, which a DB trigger syncs into `location`).

```mermaid
erDiagram
    Account ||--o{ LinkedIdentity : "has linked identities"
    Account ||--o{ RefreshToken : "owns refresh tokens"
    Account ||--o{ Listing : "owns (as agent)"
    Account ||--o{ Favorite : "saves"
    Account ||--o{ ComparisonList : "creates"
    Listing ||--o{ ListingImage : "has images"
    Listing ||--o{ ListingAmenity : "tagged with"
    Amenity ||--o{ ListingAmenity : "applies to"
    Listing ||--o{ Favorite : "referenced by"
    ComparisonList ||--o{ ComparisonMember : "contains"
    Listing ||--o{ ComparisonMember : "referenced by"
    Conversation ||--o{ ChatMessage : "contains"
    Conversation ||--o{ ChatRead : "read receipts"
    Account ||--o{ Conversation : "participates (user/agent)"
    Listing |o--o{ Conversation : "about (optional)"

    Account {
        string id PK
        string email
        string emailLower UK
        string passwordHash "nullable (OAuth-only)"
        enum role "USER|AGENT|ADMIN"
        enum status "ACTIVE|SUSPENDED|DELETION_PENDING"
        int tokenVersion
        datetime createdAt
        datetime updatedAt
    }

    LinkedIdentity {
        string id PK
        string accountId FK
        string provider "google"
        string providerId "google subject id"
        datetime createdAt
    }

    RefreshToken {
        string id PK
        string accountId FK
        string familyId "token family"
        string tokenHash UK "sha-256, never plaintext"
        enum status "ACTIVE|ROTATED|REVOKED"
        string prevId "nullable, rotation chain"
        datetime expiresAt
        datetime createdAt
    }

    LoginAttempt {
        string id PK
        string emailLower
        boolean success
        string ip "retention <= 30d"
        datetime createdAt
    }

    LinkChallenge {
        string id PK
        string challengeHash UK "sha-256 of opaque token"
        string accountId
        string provider
        string providerId
        string email
        datetime expiresAt "now + 10m"
        datetime consumedAt "nullable"
        datetime createdAt
    }

    Listing {
        string id PK
        string agentId FK
        string projectName
        string title
        string description
        string propertyType
        int price "0..1e9 THB"
        decimal areaSqm "0..10000 sqm"
        float pricePerSqm "maintained"
        int bedrooms "0..100"
        int bathrooms "0..100"
        int floor "nullable"
        string address
        string district
        string subdistrict
        float latitude "WGS84"
        float longitude "WGS84"
        enum status "DRAFT|PENDING_REVIEW|APPROVED|REJECTED|ARCHIVED"
        string rejectionReason "nullable"
        string approvedById "nullable"
        datetime approvedAt "nullable"
        datetime createdAt
        datetime updatedAt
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
        string listingId FK "nullable until bound"
        string objectKey UK
        string contentType "jpeg|png|webp"
        int sizeBytes "<= 5MB"
        boolean isPrimary
        enum status "PENDING|BOUND|DELETE_QUEUED"
        datetime createdAt
        datetime boundAt "nullable"
    }

    TransitStation {
        string id PK
        string name
        string line
        string stationType "BTS|MRT"
        float latitude
        float longitude
    }

    Favorite {
        string id PK
        string userId FK
        string listingId "listing reference"
        datetime createdAt
    }

    ComparisonList {
        string id PK
        string userId FK
        string name "1..100 chars"
        datetime createdAt
        datetime updatedAt
    }

    ComparisonMember {
        string comparisonListId PK,FK
        string listingId PK "listing reference"
        datetime createdAt
    }

    Conversation {
        string id PK
        string userId "user participant"
        string agentId "agent participant"
        string listingId "nullable"
        datetime createdAt
    }

    ChatMessage {
        string id PK
        string conversationId FK
        string senderId
        string body "1..2000 UTF-8"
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
        json filters "redacted"
        string query "<= 200 chars, nullable"
        int totalResults
        int durationMs
        string hashedAccountId "nullable"
        datetime createdAt
    }

    OperationalLog {
        string id PK
        string actorId "nullable"
        string targetId "nullable"
        string action
        string reason "nullable"
        json metadata "nullable"
        datetime createdAt
    }

    QuotaUsage {
        string id PK
        string resource UK
        bigint usedValue
        bigint limitValue
        datetime updatedAt
    }
```

> `TransitStation`, `LoginAttempt`, `LinkChallenge`, `SearchLog`,
> `OperationalLog`, and `QuotaUsage` are standalone tables (no foreign keys).
> `Favorite`, `Conversation`, and `ComparisonMember` reference `Listing` by id at
> the domain level; the diagram shows those logical relationships.

## System Flows (Sequence Diagrams)

The following diagrams reflect the actual request/validation/persistence flow of
the implementation. All REST routes are served under `/api`.

### Email Registration & Login

Registration creates a `user` account (argon2id hash). Login verifies
credentials, enforces the failed-attempt lockout, and issues a short-lived JWT
access token plus a rotating refresh token. The same generic error is returned
for an unknown email and a wrong password.

```mermaid
sequenceDiagram
    actor Client
    participant API as NestJS API
    participant Pwd as PasswordService (argon2id)
    participant Throttle as LoginThrottleService
    participant DB as PostgreSQL

    Client->>API: POST /auth/register {email, password}
    API->>API: ValidationPipe (email, password 12..128)
    API->>DB: find account by emailLower
    alt email already exists
        API-->>Client: 409 CONFLICT
    else new email
        API->>Pwd: hash(password)
        Pwd-->>API: argon2id hash
        API->>DB: create Account (role=USER)
        API-->>Client: 201 {id, email, role}
    end

    Client->>API: POST /auth/login {email, password}
    API->>Throttle: isLockedOut(emailLower)?
    alt locked (>=10 fails / 15m)
        API-->>Client: 401 "Invalid email or password"
    else not locked
        API->>DB: find account by emailLower
        API->>Pwd: verify(hash, password)
        alt invalid credentials
            API->>DB: record failed LoginAttempt
            API-->>Client: 401 "Invalid email or password"
        else valid
            API->>DB: create RefreshToken (new family, hashed)
            Note over API,DB: access token = 15m JWT (carries tokenVersion)<br/>refresh token = 30d, only its hash is stored
            API-->>Client: 200 {accessToken, refreshToken, ...}
        end
    end
```

### Refresh Token Rotation & Reuse Detection

Each refresh rotates the token within its family. Presenting a token that was
already rotated or revoked signals theft, so the entire token family is revoked.

```mermaid
sequenceDiagram
    actor Client
    participant API as NestJS API
    participant Token as TokenService
    participant DB as PostgreSQL

    Client->>API: POST /auth/refresh {refreshToken}
    API->>Token: rotate(refreshToken)
    Token->>DB: find RefreshToken by tokenHash
    alt token not found
        API-->>Client: 401 UNAUTHORIZED
    else token found but status != ACTIVE
        Note over Token,DB: reuse of a rotated/revoked token = theft
        Token->>DB: revoke entire token family
        API-->>Client: 401 UNAUTHORIZED
    else active but expired
        Token->>DB: mark token REVOKED
        API-->>Client: 401 UNAUTHORIZED
    else active & valid
        Token->>DB: mark current token ROTATED
        Token->>DB: create next RefreshToken (same family)
        API-->>Client: 200 {accessToken, refreshToken}
    end
```

### Google OAuth & Account Linking

A verified Google email with no matching account creates a linked `user`. If the
email matches an existing local account, the API issues a 10-minute challenge;
the owner must confirm their password before the identity is linked.

```mermaid
sequenceDiagram
    actor Client
    participant API as NestJS API
    participant Google as Google Token Verifier
    participant DB as PostgreSQL

    Client->>API: POST /auth/google {idToken}
    API->>Google: verify(idToken)
    Google-->>API: {providerId, email, emailVerified}
    alt email missing or unverified
        API-->>Client: 401 UNAUTHORIZED
    else already-linked Google id
        API->>DB: find LinkedIdentity
        API->>DB: issue new session (role unchanged)
        API-->>Client: 200 {status: authenticated, tokens}
    else email matches existing local account
        API->>DB: create LinkChallenge (hashed, TTL 10m)
        API-->>Client: 200 {status: link_challenge_required, challenge}
        Client->>API: POST /auth/google/link/confirm {challenge, password}
        API->>DB: load challenge + account
        alt expired / wrong password
            API-->>Client: 401 (nothing created)
        else confirmed
            API->>DB: create LinkedIdentity + consume challenge (tx)
            API-->>Client: 200 {tokens} (role & data preserved)
        end
    else brand-new verified email
        API->>DB: create Account (USER) + LinkedIdentity
        API-->>Client: 200 {status: authenticated, tokens}
    end
```

### Listing Lifecycle & Moderation

An agent drafts and submits a listing; an admin approves or rejects it. Only
`approved` listings are visible on public endpoints, and every moderation action
is written to the operational log.

```mermaid
sequenceDiagram
    actor Agent
    actor Admin
    actor Public
    participant API as NestJS API
    participant DB as PostgreSQL

    Agent->>API: POST /listings (create)
    API->>DB: insert Listing (status=DRAFT, owner=agent)
    API-->>Agent: 201 {id, status: DRAFT}

    Agent->>API: POST /listings/:id/submit
    API->>DB: load listing (ownership check)
    alt missing fields or no bound image
        API-->>Agent: 422 UNPROCESSABLE_ENTITY
    else complete
        API->>DB: status -> PENDING_REVIEW
        API-->>Agent: 200 {status: PENDING_REVIEW}
    end

    Public->>API: GET /listings/:id
    API-->>Public: 404 (hidden while not approved)

    Admin->>API: POST /listings/:id/approve
    API->>DB: status -> APPROVED (+ approvedBy, approvedAt)
    API->>DB: write OperationalLog (LISTING_APPROVE)
    API-->>Admin: 200 {status: APPROVED}

    Public->>API: GET /listings/:id
    API-->>Public: 200 {approved listing}
```

### Image Upload via Cloudflare R2

File bytes never pass through the API. The client uploads directly to R2 using a
presigned URL, then asks the API to verify and bind the object.

```mermaid
sequenceDiagram
    actor Agent
    participant API as NestJS API
    participant Quota as QuotaService
    participant R2 as Cloudflare R2
    participant DB as PostgreSQL

    Agent->>API: POST /listings/:id/images/presign {contentType}
    API->>DB: verify listing ownership
    API->>Quota: assertPresignAllowed()
    alt storage >= 90% or over quota
        API-->>Agent: 507 STORAGE_QUOTA_EXCEEDED
    else allowed
        API->>DB: create ListingImage (status=PENDING)
        API->>R2: generate presigned PUT URL (<= 10m)
        API-->>Agent: 201 {imageId, uploadUrl, objectKey}
        Agent->>R2: PUT file bytes (direct upload)
        R2-->>Agent: 200 OK
        Agent->>API: POST /listings/:id/images/confirm {imageId}
        API->>R2: HEAD object (verify type & size)
        alt invalid type/size or missing
            API-->>Agent: 422 UNPROCESSABLE_ENTITY
        else valid
            API->>DB: status -> BOUND (+ real size/type)
            API->>Quota: recomputeR2Usage()
            API-->>Agent: 200 {status: BOUND}
        end
    end
```

### Real-time Chat (WebSocket)

The socket authenticates on connect. Messages are persisted before any event is
emitted, then delivered to the conversation room; history and read receipts are
available over both WebSocket and REST.

```mermaid
sequenceDiagram
    actor User
    participant WS as Chat Gateway (socket.io)
    participant Chat as ChatService
    participant DB as PostgreSQL

    User->>WS: connect(/ws/chat) with access token
    WS->>Chat: verifyAccessToken(token)
    alt invalid / expired token
        WS-->>User: auth_error + disconnect
    else authenticated
        WS-->>User: connected
        User->>WS: emit "send" {conversationId, body}
        WS->>Chat: sendMessage(conversationId, senderId, body)
        Chat->>DB: assert participant + validate body (1..2000)
        alt not a participant
            Chat-->>WS: 403 error
            WS-->>User: error event
        else rate limit exceeded (>30/min)
            Chat-->>WS: 429 + Retry-After
            WS-->>User: error event
        else ok
            Chat->>DB: persist ChatMessage
            Note over Chat,DB: persist BEFORE emitting (Req 13.6)
            Chat-->>WS: stored message (server id + timestamp)
            WS-->>User: "message" delivered to conversation room
        end
        User->>WS: emit "read" {conversationId}
        WS->>DB: upsert ChatRead (lastReadAt)
    end
```

## Getting Started

### Prerequisites

- Node.js LTS (tested on v24)
- Docker (for local PostGIS), or a PostgreSQL 16 instance with the PostGIS
  extension available

### Installation

```bash
# 1. Start PostGIS locally (mapped to host port 5433 to avoid clashing with a
#    local PostgreSQL on 5432).
docker compose up -d

# 2. Install dependencies (postinstall generates the Prisma client).
npm install

# 3. Apply migrations and seed reference data (amenities, transit stations).
npm run prisma:migrate
npm run prisma:seed
```

### Configuration

Copy `.env.example` to `.env` and adjust values. Secrets and service credentials
are read from environment configuration only — they are never returned by the
API or written to logs.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | PostgreSQL + PostGIS connection string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | JWT signing secrets |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | Token lifetimes (default `15m` / `30d`) |
| `CORS_ORIGINS` | Comma-separated allowlist (include your frontend origin) |
| `BODY_LIMIT_BYTES` | Max JSON body size (default `1048576` = 1 MB) |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` / `_CALLBACK_URL` | Google OAuth |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare R2 credentials |
| `R2_BUCKET`, `R2_ENDPOINT`, `R2_PUBLIC_BASE_URL` | R2 bucket configuration |
| `R2_STORAGE_LIMIT_BYTES` | Storage quota (default 1 GB) |
| `RATE_LIMIT_AUTH_PER_MIN` | Auth endpoints, default `10`/min/IP |
| `RATE_LIMIT_SEARCH_PER_MIN` | Search endpoints, default `60`/min |
| `RATE_LIMIT_MUTATION_PER_MIN` | Mutations, default `30`/min |
| `RATE_LIMIT_CHAT_PER_MIN` | Chat messages, default `30`/min |

### Run

```bash
npm run start:dev     # watch mode → http://localhost:3000/api
npm run start:prod    # run the compiled build (dist/main.js)
```

The API is served under the `/api` prefix (there is no version segment in the
path). The API version is `v1`, exposed via `GET /api/system/info` and the
`X-API-Version` response header.

## Testing

```bash
npm test          # unit + integration (requires the database to be running)
npm run test:cov  # with coverage
npm run lint      # ESLint + Prettier
npm run build     # type-check and compile
```

Integration tests run against the real database and **skip automatically when
the database is unreachable**, so the suite never fails in environments without
a database.

## API Documentation (Swagger)

Interactive OpenAPI 3.0 documentation is generated from the code (decorators +
DTOs) and served with Swagger UI while the app runs:

| URL | Description |
|-----|-------------|
| `GET /api/docs` | Swagger UI — **English** |
| `GET /api/docs/th` | Swagger UI — **ภาษาไทย** |
| `GET /api/docs-json` | Raw OpenAPI JSON |

- A **language switch** button (EN | ไทย) appears at the top-right of each page.
  The Thai docs localize the overview and tag descriptions; request/response
  schemas and examples are shared.
- Click **Authorize** and paste the `accessToken` from `POST /auth/login`; it is
  remembered across reloads (`persistAuthorization`), so QA can "Try it out" on
  protected endpoints immediately.
- Every operation documents its success and error responses; all errors share
  the `{ code, message, fieldErrors, requestId, timestamp }` shape.

Export the spec to a file (for Postman/Redoc/partners) — requires the database
to be running:

```bash
npm run openapi:export   # writes openapi.json
```

## API Overview

All paths are prefixed with `/api`.

| Area | Method & Path | Notes |
|------|---------------|-------|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | Email/password + token lifecycle |
| Auth | `POST /auth/google`, `POST /auth/google/link/confirm` | Google OAuth + account linking |
| Users | `GET /users/me`, `PATCH /users/me`, `PATCH /users/me/password`, `DELETE /users/me/google` | Self-service (authenticated) |
| Listings | `POST /listings`, `GET /listings/mine`, `PATCH /listings/:id`, `POST /listings/:id/submit`, `POST /listings/:id/archive` | Agent-owned |
| Listings | `POST /listings/:id/approve`, `POST /listings/:id/reject` | Admin moderation |
| Listings | `GET /listings/:id` | Public (approved only) |
| Images | `POST /listings/:listingId/images/presign`, `POST .../confirm`, `GET .../:imageId/url`, `DELETE .../:imageId` | Presigned R2 uploads |
| Search | `GET /search/listings` | Text + structured filters + cursor pagination |
| Spatial | `GET /search/radius`, `GET /search/nearest-transit` | PostGIS spatial search |
| Map | `GET /map` | Bounds + clustering |
| Favorites | `POST /favorites`, `GET /favorites`, `DELETE /favorites/:listingId` | User-scoped |
| Comparison | `POST /comparisons`, `GET /comparisons`, `GET /comparisons/:id`, `POST /comparisons/:id/members`, `DELETE /comparisons/:id/members/:listingId` | Includes Value Score |
| Chat (REST) | `POST /conversations`, `GET /conversations/:id/messages`, `POST /conversations/:id/messages`, `GET /conversations/:id/sync`, `POST /conversations/:id/read` | History + read receipts |
| Chat (WS) | `ws(s)://<host>/ws/chat` | Authenticated socket.io namespace |
| Admin | `GET /admin/accounts`, `GET /admin/listings`, `POST /admin/accounts/:id/suspend`, `POST /admin/accounts/:id/restore`, `PATCH /admin/accounts/:id/role`, `GET /admin/stats`, `GET /admin/trends`, `GET /admin/export/search-stats` | Admin only |
| System | `GET /system/info` | Version, retention, SLA disclaimer, out-of-scope list, Value Score formula |
| Health | `GET /health` | Readiness + PostgreSQL connectivity |

## Project Structure

```
.
├── prisma/
│   ├── schema.prisma          # data model
│   ├── migrations/            # versioned migrations (incl. PostGIS setup)
│   └── seed.ts                # amenities + transit stations
├── src/
│   ├── main.ts                # bootstrap: prefix, helmet, CORS, HTTPS, Swagger, body limit
│   ├── app.module.ts          # root module + global guards
│   ├── common/                # config, prisma, errors, pagination, auth guards,
│   │                          #   logging, throttler, security
│   └── modules/               # 15 feature modules (see Architecture)
├── test/
│   ├── jest.setup.ts          # loads .env, forces NODE_ENV=test
│   └── ...
├── docker-compose.yml         # local PostGIS
├── render.yaml                # Render deployment blueprint
└── .env.example
```

## Deployment

The repository includes `render.yaml`, a Render Blueprint:

1. Create a new Blueprint instance from this repository on Render.
2. Set deploy-time secrets: `CORS_ORIGINS`, `GOOGLE_OAUTH_*`, and `R2_*`.
3. Deploy. Render will:
   - build (`npm ci && npm run build`),
   - run versioned migrations **before** routing traffic
     (`preDeployCommand: npm run release`) — a failed migration aborts the deploy
     and keeps the previous release running,
   - start the server (`npm run start:prod`),
   - probe `GET /api/health`.

The PostgreSQL instance must have the PostGIS extension available; the initial
migration runs `CREATE EXTENSION IF NOT EXISTS postgis`.

> This is a portfolio demo with **no SLA**. Availability depends on free-tier
> limits, and a cold start may take up to 60 seconds.

## Security & Dependencies

### Security posture

- **Passwords** hashed with argon2id (salted, memory-hard); only the hash is
  stored.
- **Sessions** use short-lived JWT access tokens (15m) plus rotating refresh
  tokens (30d) with **reuse detection** — replaying a rotated/revoked token
  revokes the whole token family. Only refresh-token hashes are stored.
- **Authorization** — role-based (`user`/`agent`/`admin`) with ownership checks;
  hidden resources return `404` rather than revealing their existence.
- **Transport & headers** — HTTPS/WSS enforced outside local development,
  security headers via helmet, and a CORS allowlist from `CORS_ORIGINS`.
- **Input & injection** — global validation (whitelist + type/range checks);
  all spatial queries use bound parameters (never string interpolation).
- **Rate limiting** — per-bucket (auth/search/mutation/chat) keyed by account or
  IP, returning `429` + `Retry-After`.
- **Secrets** are read from environment configuration only and never returned by
  the API or written to logs; `500` responses never leak stack traces or SQL.
- **Privacy & retention** — Search_Log 180d, Chat 365d, Operational_Log 30d, IP
  data 30d, with scheduled cleanup and account-deletion anonymization.

### Dependency audit

Third-party advisories are tracked with `npm audit`. Fixable, non-breaking
advisories are resolved, and a few transitive packages are pinned to safe
versions via `overrides` in `package.json`:

```jsonc
"overrides": {
  "tmp": "^0.2.7", "webpack": "^5.111.1", "picomatch": "^4.0.7",
  "qs": "^6.14.0", "lodash": "^4.18.1"
}
```

Remaining advisories require a major framework upgrade (NestJS 12 / Swagger 12)
and are mostly **build/dev tooling** that is not part of the production runtime.
They are deferred to a dedicated upgrade so the current release stays stable.
Run `npm audit` to see the live status.

## Scope & Non-Goals

This version is intentionally **deterministic and AI-free**. The following are
explicitly out of scope:

- AI/ML recommendations and personalized ranking
- LLM natural-language query parsing
- Chatbots and generative content
- Predictive/dynamic pricing

Search and the Value Score are rule-based and versioned. The out-of-scope list
and the Value Score formula are exposed at runtime via `GET /api/system/info`.

## Repository

```bash
git clone <your-repo-url>
cd condo-finder-backend
```

## License

Released under the [MIT License](./LICENSE).
