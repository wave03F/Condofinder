# Condo Finder — Web (Frontend)

Next.js 14 (App Router) frontend for the Condo Finder backend. It talks to the
NestJS API under `/api` (proxied to the backend during development via a Next.js
rewrite, so the browser makes same-origin requests and needs no CORS). Real-time
chat connects directly to the Socket.IO gateway (`/ws/chat`).

> Like the backend, the frontend is **deterministic** — there is no AI/LLM.
> Search is filter + text based, and the Value Score is a fixed weighted formula
> computed by the backend.

## Features

- **Authentication** — register / login, JWT access + rotating refresh with
  transparent refresh on `401`, optional Google sign-in (Google Identity
  Services) with account linking.
- **Search** — filter + text search with cursor pagination (`useInfiniteQuery`),
  plus a listing detail page with an image gallery and nearest-transit info.
- **Map (Leaflet)** — `/map` bounding-box pins/clusters, `/search/radius`
  (radius search), and `/search/nearest-transit`.
- **Favorites** — save/unsave listings.
- **Comparison + Value Score** — build comparison lists and view the
  deterministic Value Score per listing.
- **Chat** — real-time user ↔ agent messaging over Socket.IO with history sync.
- **Agent** — create/edit listings and manage images via the presigned-URL
  upload flow (`/agent/*`).
- **Admin** — account and listing moderation dashboards (`/admin/*`).
- **i18n** — English/Thai locale strings via a locale context.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 14 (App Router) + TypeScript |
| Styling | Tailwind CSS |
| Data fetching | TanStack Query (cursor pagination via `useInfiniteQuery`) |
| Maps | Leaflet (via `react-leaflet` / dynamic import) |
| Realtime | `socket.io-client` |
| Auth | JWT access + rotating refresh, stored client-side; transparent refresh on 401 |

## Prerequisites

- Node.js LTS
- The **backend running** on `http://localhost:3000` (see the backend README):
  ```bash
  # in the backend folder (../Backend):
  docker compose up -d          # PostGIS
  npm run start:dev             # NestJS on :3000/api
  ```

## Getting Started

```bash
# from this folder (frontend/)
cp .env.local.example .env.local   # set BACKEND_ORIGIN, and WS/Google vars if used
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
| `BACKEND_ORIGIN` | Backend origin that Next.js proxies `/api/*` to (server-side rewrite) | `http://localhost:3000` |
| `NEXT_PUBLIC_WS_URL` | Socket.IO base URL for chat. **Not** proxied through `/api` — must point directly at the backend in production, or chat fails silently | `http://localhost:3000` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google Identity Services client ID. If unset, the Google sign-in button is not rendered | (unset) |

In production (e.g. Vercel), set `BACKEND_ORIGIN` to the deployed backend URL and
`NEXT_PUBLIC_WS_URL` to the backend's public origin (the WS connection does not go
through the `/api` rewrite).

## Structure

```
src/
  app/
    layout.tsx            # root layout (Providers + NavBar)
    page.tsx              # home (hero + search + recent listings)
    login/ register/      # auth pages
    account/              # profile & settings
    search/               # listing search (filters + infinite scroll)
    search/radius/        # radius (spatial) search
    search/nearest-transit/
    map/                  # Leaflet map view
    listings/[id]/        # listing detail (gallery + nearest transit)
    favorites/            # saved listings
    comparisons/          # comparison lists + Value Score
    messages/             # chat conversations
    agent/                # agent listing + image management
    admin/                # moderation dashboards
    system/               # system info (scope, retention, value score)
  components/
    providers.tsx         # TanStack Query + Auth + Locale providers
    nav-bar.tsx           # top nav + mobile drawer
    listing-card.tsx      # listing card (with image thumbnail)
    listing-image.tsx     # resolves presigned read URLs for images
    listing-form.tsx      # agent create/edit form
    image-manager.tsx     # presigned upload flow (presign → PUT → confirm)
    listing-actions.tsx   # favorite / contact actions
    add-to-comparison.tsx # add-to-comparison dialog
    leaflet-map.tsx       # Leaflet wrapper
    ui/atoms.tsx          # shared UI atoms (Button, Input, Select, ...)
    ui/skiper39.tsx       # CrowdCanvas hero backdrop (21st.dev)
  lib/
    api-client.ts         # typed fetch wrapper (Bearer, refresh, error shape)
    api.ts                # all API groups (auth/search/listings/... )
    chat-socket.ts        # Socket.IO client wrapper
    auth-context.tsx      # useAuth() + AuthProvider
    auth-storage.ts       # token storage (localStorage)
    locale-context.tsx    # i18n locale + t()
    types.ts              # API types (mirror backend DTOs)
    format.ts / utils.ts  # formatting + cn() helper
```

## Notes

- **Images** — the browser resolves a short-lived presigned read URL from the
  public `GET /listings/:id/images/:imageId/url` endpoint (only images on
  APPROVED listings are exposed). See `components/listing-image.tsx`.
- **Error handling** — the client parses the backend's canonical error body
  (`{ code, message, fieldErrors, requestId, timestamp }`) into an `ApiError`;
  forms surface `fieldErrors` per field.
- **Token refresh** — a `401` on an authenticated request triggers a single
  transparent refresh (shared across concurrent requests) and one retry.
- **Token storage (deliberate trade-off)** — access + refresh tokens are stored
  in `localStorage` for simplicity in this demo. The risk is that a successful
  XSS could read the tokens; a production build should prefer `HttpOnly` cookies
  with CSRF protection (which also requires changes to the auth controller, the
  API client, and the WebSocket handshake). This choice is intentional and
  mitigated by a **Content Security Policy** and related security headers set in
  `next.config.mjs` (`headers()`), which constrain script sources and reduce the
  XSS blast radius. The CSP still allows `'unsafe-inline'` for scripts (needed by
  Next.js's inline bootstrap and GSAP); tightening this with nonces/hashes is the
  recommended next step for production.
