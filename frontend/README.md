# Condo Finder — Web (Frontend)

Next.js 14 (App Router) frontend for the Condo Finder backend. Talks to the
NestJS API under `/api` (proxied to the backend during development to avoid
CORS). MVP scope: authentication (register/login) and listing search + detail.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 14 (App Router) + TypeScript |
| Styling | Tailwind CSS |
| Data fetching | TanStack Query (cursor pagination via `useInfiniteQuery`) |
| Auth | JWT access + rotating refresh, stored client-side; transparent refresh on 401 |

## Prerequisites

- Node.js LTS
- The **backend running** on `http://localhost:3000` (see the backend README):
  ```bash
  # in the backend folder (../):
  docker compose up -d          # PostGIS
  npm run start:dev             # NestJS on :3000/api
  ```

## Getting Started

```bash
# from this folder (frontend/)
cp .env.local.example .env.local   # optional; defaults to http://localhost:3000
npm install
npm run dev                        # http://localhost:3001
```

The dev server runs on **port 3001** (the backend uses 3000). Next.js rewrites
proxy `/api/*` to `BACKEND_ORIGIN`, so the browser makes same-origin requests
and no CORS configuration is needed.

## Scripts

```bash
npm run dev        # dev server on :3001
npm run build      # production build (type-checks all routes)
npm run start      # run the production build on :3001
npm run lint       # Next.js ESLint
npm run typecheck  # tsc --noEmit
```

## Configuration

| Variable | Purpose | Default |
|----------|---------|---------|
| `BACKEND_ORIGIN` | Backend origin that Next.js proxies `/api/*` to | `http://localhost:3000` |

In production (e.g. Vercel), set `BACKEND_ORIGIN` to the deployed backend URL
(Render). The frontend always calls same-origin `/api/*`.

## Structure

```
src/
  app/
    layout.tsx            # root layout (Providers + NavBar)
    page.tsx              # home
    login/ register/      # auth pages
    search/               # listing search (filters + infinite scroll)
    listings/[id]/        # listing detail
  components/
    providers.tsx         # TanStack Query + Auth providers
    nav-bar.tsx
  lib/
    api-client.ts         # typed fetch wrapper (Bearer, refresh, error shape)
    api.ts                # authApi + listingsApi
    auth-context.tsx      # useAuth() + AuthProvider
    auth-storage.ts       # token storage (localStorage)
    types.ts              # API types (mirror backend DTOs)
```

## Notes

- **Error handling** — the client parses the backend's canonical error body
  (`{ code, message, fieldErrors, requestId, timestamp }`) into an `ApiError`;
  the register form surfaces `fieldErrors` per field.
- **Token refresh** — a `401` on an authenticated request triggers a single
  transparent refresh (shared across concurrent requests) and one retry.
- **Roadmap** — map view (`/map` + MapLibre), favorites, comparison + Value
  Score, and real-time chat (socket.io) are planned next.
