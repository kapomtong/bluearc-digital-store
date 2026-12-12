# BlueArc Digital Store — Architecture & Design

## Product and architecture
BlueArc is a single-store Thai digital goods storefront prototype, not a multi-tenant store builder and not a visual copy of Rexzy. It uses the initialized React 19 + Vite client and Express/tRPC server template. The current milestone is a front-end demonstration with local component state and clearly labelled demo data. No wallet, purchase, game top-up, or mini-game action creates a real transaction.

The app keeps the starter's server and database resources available, but the requested application data store is the owner's active Supabase project. Its BlueArc tables live in a dedicated `bluearc` schema; existing `public` application tables remain untouched. Schema foundation and row-level security are applied, and access for API roles is revoked until an authenticated runtime is configured. The demo UI has no runtime Supabase connection and all checkout/top-up/game actions remain local only. Never expose a Supabase service-role key in browser code. TrueMoney Gift / Ang Pao and game-provider adapters remain disabled placeholders until the owner supplies official API documentation and secrets.

Core paths: `client/src/App.tsx` defines `/` and `/admin`; `client/src/pages/Home.tsx` contains storefront flows; `client/src/pages/Admin.tsx` contains the clickable demonstration back office; `client/src/index.css` owns the shared visual system; `public/manus-routes.json` records application routes; `supabase/migrations/` holds additive PostgreSQL schema changes once the destination project is confirmed and active.

## Design direction
- **Design movement:** Contemporary digital-commerce editorial with a restrained gaming-tech accent.
- **Core principles:** Trust before spectacle; compact and scannable product information; clear separation between sample and live states; mobile-first actions.
- **Color philosophy:** Midnight navy anchors trust and focus, white keeps commerce readable, pale ice-blue and cyan indicate interactivity without implying a live payment state.
- **Layout paradigm:** Wide storefront with a high-contrast hero, side-by-side promotional rail on desktop, and stacked cards on mobile; admin uses a persistent dark navigation rail and a spacious operations canvas.
- **Signature elements:** A crisp electric-blue capsule around DEMO labels; thin cyan linework around key cards; a BlueArc “BA” orbit mark made from simple geometric forms.
- **Interaction philosophy:** Every meaningful button changes the visible state (filter, tab, dialog, demo confirmation, or route); money-related demo actions clearly state that no provider is contacted and no wallet balance changes.
- **Animation:** Short 160–240 ms ease-out transitions for hover/focus and dialog entry; no looping motion that distracts from prices or status.
- **Typography system:** System sans-serif stack for Thai legibility; heavy compact headings, medium labels, high-contrast body copy, and monospaced styling only for demo references/IDs.
- **Brand essence:** A friendly, transparent home for digital game goods and top-ups; personality: clear, quick, dependable.
- **Brand voice:** Headlines are energetic but restrained; actions use concrete verbs. Examples: “เกมโปรด เติมได้ในไม่กี่คลิก” and “ดูรายการตัวอย่างก่อนเชื่อม API จริง”.
- **Wordmark & logo:** Original “BlueArc” wordmark beside a compact BA orbit symbol; no borrowed Rexzy marks or artwork.
- **Signature brand color:** Arc cyan `#33C9FF`, paired with midnight navy `#091529` and ice blue `#EAF6FF`.

## Data and integration principles
- Currency amounts are displayed as fixed demo values; demo inputs never modify persisted balances.
- Future wallet changes must use an append-only ledger and server-side idempotent transactions.
- Future game-top-up and TrueMoney Gift adapters must be server-only; never invent provider endpoints, callback signatures, or fees.
- Admin interactions in this prototype are visual demonstrations only; the `/admin` page is not authentication or authorization.
- Use additive Supabase migrations and explicit row-level security before any customer or financial data is persisted.
