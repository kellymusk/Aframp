# Architecture

AFRAMP is a Next.js App Router application. Its page routes, API handlers, client-side state, and
service integrations live in the same repository.

```mermaid
flowchart TD
  Browser[Browser] --> Pages["app/* page routes"]
  Pages --> UI["components/* and hooks/*"]
  UI -->|fetch /api/*| Middleware["middleware.ts (API rate limit)"]
  Middleware --> Handlers["app/api/* route handlers"]
  Handlers --> Services["lib/* services"]
  Services --> Providers["Payment gateways, CoinGecko, Stellar"]
  Handlers -->|JSON response| UI
  UI --> Wallet["Wallet provider and sessionStorage"]
```

## Requests and API routes

Page URLs are defined by the folders under `app/`; client components and hooks call the app's
same-origin `/api/*` endpoints. `middleware.ts` matches `/api/:path*` and applies an IP-based
Upstash Redis rate limit before the route handler runs. Handlers validate and process requests,
then use service code under `lib/` or call an external provider. For example,
`app/api/exchange-rate/route.ts` fetches CoinGecko rates, while bill-payment handlers use
`lib/bills/payment-gateway.ts`.

There is currently no `/backend/*` proxy in this repository. The app's server endpoints are the
Next.js route handlers under `app/api/`.

## Wallet state and authentication

Wallet connection is client-side. The wallet hooks connect to a wallet provider and
`lib/wallet/session.ts` stores the selected wallet name, address, and address list in
`sessionStorage`, so that state lasts for the browser tab session. This is wallet UI state, not a
server session or authentication cookie; API handlers should not treat it as server-verified
identity.

## Client data loading

Client hooks use `fetch` with React state/effects for loading, errors, and refresh behavior; SWR is
not installed or used. For example, `hooks/use-exchange-rate.ts` fetches `/api/exchange-rate`,
retries failures, refreshes periodically, and keeps a local cached rate as a fallback. The
corresponding API handler asks Next.js to revalidate its upstream CoinGecko request every 20
seconds.

## Route and code map

These are feature route folders, not parenthesized Next.js route groups:

| Location                                                        | Responsibility                                 |
| --------------------------------------------------------------- | ---------------------------------------------- |
| `app/dashboard/`, `app/portfolio/`, `app/send/`, `app/receive/` | Wallet and dashboard screens                   |
| `app/onramp/`, `app/offramp/`, `app/bills/`                     | Payment and bill flows                         |
| `app/onboarding/`, `app/signup/`, `app/wallet-setup/`           | Onboarding and wallet setup                    |
| `app/api/`                                                      | Server-side API route handlers                 |
| `components/`                                                   | Page and reusable UI components                |
| `hooks/`                                                        | Client-side state and data-loading hooks       |
| `lib/`                                                          | Wallet, payment, bill, and other service logic |
| `middleware.ts`                                                 | Rate limiting for API routes                   |
