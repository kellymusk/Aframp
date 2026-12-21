# ADR-002: Browser-to-Backend Direct API Calls (No BFF Layer)

**Status:** Superseded by [ADR 001: Keep Backend Requests Behind a Same-Origin Proxy](../adr-001-backend-proxy.md)  
**Date:** 2024-01-15  
**Deciders:** Core engineering team  
**Ticket / Issue:** [#523](https://github.com/aframp/aframp/issues/523)

---

## Current Setup

The application now keeps the backend origin in the server-only `NEXT_API_URL`
environment variable, with no default. Browser requests use the same-origin
`/backend/...` path, which Next.js rewrites to that backend. Each environment
must configure `NEXT_API_URL`; see [ADR 001](../adr-001-backend-proxy.md) for
the current decision and consequences.

This setup supersedes the direct browser-to-backend decision below.

## Original Context

Aframp's frontend was a Next.js application. The backend is a separate
Rust/Axum service (`Aframp-backend`).

A common pattern in Next.js applications is to place a **Backend-for-Frontend
(BFF)** layer — Next.js API Routes (`app/api/`) — between the browser and the
upstream service. The BFF acts as a proxy/adapter: the browser only ever talks
to the Next.js origin, and the Next.js server talks to the real backend.

The original decision was whether to adopt the BFF pattern or let the browser
call the Rust backend directly.

The key constraints that influenced that decision:

1. The backend already implements a complete, typed REST API with its own
   authentication (JWT Bearer tokens).
2. The frontend had no server-side secrets that needed to be forwarded to the
   backend — all auth tokens originated in the browser after a successful login.
3. Auth tokens were 24-hour JWTs with no refresh token path; the session
   lifecycle was managed entirely client-side (`components/session-provider.tsx`).
4. The application was deployed as a static/standalone Next.js build (Vercel,
   Docker), not as a full Node.js server with persistent runtime state.
5. No Next.js server-side pages required backend data at render time (all pages
   were `'use client'` or were public static pages with no auth).

## Original Decision (Superseded)

The original decision was **not** to introduce a BFF layer. The browser called
the Rust/Axum backend directly using `fetch()` with an
`Authorization: Bearer <token>` header (`lib/api.ts`). There were no Next.js API
routes (`app/api/` did not exist).

The backend's CORS policy allowed requests from the frontend origin
(`CORS_ALLOWED_ORIGINS` on the backend, defaulting to `http://localhost:3001`
to match the dev server).

## Original Rationale

### Considered alternatives

| Option                                | Pros                                                                                                                                                                       | Cons                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Direct browser → backend (chosen)** | Zero additional latency hop; no duplicated route code; backend is the single source of truth for the API contract; no Next.js server to keep warm or scale for API traffic | CORS must be configured correctly on the backend; bearer token visible to JavaScript (mitigated by localStorage decision, see ADR-004)                                                                                                                                                                  |
| BFF via Next.js API Routes            | Hides backend origin from the client; can forward HttpOnly cookies; one origin for all requests (simpler CORS); server-side request coalescing                             | Additional latency for every API call (browser → Next.js → Rust); duplicates all routes; requires a persistent Next.js server (higher hosting cost / cold-start risk on serverless); any bug in the proxy layer becomes an incident; no clear benefit given the existing backend exposes a complete API |
| GraphQL gateway                       | Single flexible endpoint; per-client field selection                                                                                                                       | Over-engineered for the current API surface (< 10 endpoints); no existing GraphQL schema on the backend; adds a runtime dependency                                                                                                                                                                      |

### Why a BFF was originally considered unnecessary

A BFF is most valuable when:

- The browser cannot be trusted with credentials (e.g., the upstream service
  uses a shared secret that must not leave the server). The JWT was the
  credential, and it already lived in the browser by design.
- Multiple upstream services need to be aggregated into a single request. At
  the time, there was exactly one backend service.
- The backend API is versioned independently and the BFF provides a stable
  adapter. At the time, both frontend and backend were co-owned and versioned
  together.
- SSR/RSC needs data at render time. At the time, pages were client-rendered
  and fetched data after mount.

### Historical CORS configuration note

The original direct-call decision required the backend to allow the deployed
frontend URL through its CORS middleware. Browser requests now stay on the
application origin and are forwarded by the Next.js rewrite; see the current
setup above and [ADR 001](../adr-001-backend-proxy.md).

## Original Consequences (Historical)

### Positive

- No additional network hop meant every API call was as fast as possible.
- No duplicated route definitions needed to be kept in sync between Next.js
  and Rust.
- The Rust backend's API was the canonical contract; the frontend's
  `lib/api.ts` was a thin typed wrapper, not an abstraction layer.
- No Node.js server process was needed at runtime — the Next.js app could be
  deployed as a fully static/standalone build.
- Infrastructure was simpler: one service to scale for API traffic rather than
  two.

### Negative / Risks

- **CORS misconfiguration** was a deployment footgun: if
  `CORS_ALLOWED_ORIGINS` on the backend did not include the production
  frontend URL, every API call failed with a CORS preflight error.
- **Bearer token in JavaScript**: the token was stored in `localStorage` and
  attached to every request by JavaScript. This meant XSS that could run
  arbitrary script could read the token. See ADR-004 for the token-storage
  security review.

### Neutral

- API errors surfaced directly to the browser without sanitisation by a proxy
  layer. The Rust backend was responsible for not leaking internal details in
  error responses.
- Adding Next.js API routes for specific use cases (webhooks, server-side
  Paystack callbacks) remained possible without changing the original
  architectural decision.

## Links

- [`lib/api.ts`](../../lib/api.ts) — typed client wrapping backend calls
- [`components/session-provider.tsx`](../../components/session-provider.tsx) — JWT lifecycle management
- [ADR 001: Keep Backend Requests Behind a Same-Origin Proxy](../adr-001-backend-proxy.md) — current backend request setup
- [ADR-004: CSRF Protection and Token Storage](./0004-csrf-protection.md)
- [Backends for Frontends — Sam Newman](https://samnewman.io/patterns/architectural/bff/)
