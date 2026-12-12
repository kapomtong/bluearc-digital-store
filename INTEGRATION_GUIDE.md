# BlueArc integration guide

This prototype uses local demo state only. It does not call TrueMoney, a game provider, or a payment processor. The Supabase foundation migration creates an isolated `bluearc` schema; it does not change the existing `public` schema.

## Deploying on Vercel
The root `vercel.json` uses `pnpm install --frozen-lockfile`, runs `pnpm build:static`, serves `dist/public`, forwards `/api/*` to the shared Node.js Function in `api/index.ts`, and falls back to `index.html` for client-side routes. Import the repository root; no deployment credentials are committed.

Manus OAuth login requires runtime configuration such as `MANUS_PROJECT_ID`, `MANUS_OAUTH_PORTAL_URL`, `MANUS_OAUTH_API_URL`, and `MANUS_JWT_SECRET`. User records for the existing starter auth flow use `DATABASE_URL` as a MySQL connection string; it is not a Supabase PostgreSQL URL. `OWNER_OPEN_ID` is used when assigning the starter admin role. Add only the values needed in Vercel Project Settings, never in Git or `VITE_*` variables. `MANUS_API_KEY` is server-only and should be set only if a server-side Manus API integration is enabled.

Deploying the demo UI does not make checkout, wallet, mini-games, or admin actions live. The current application has no runtime Supabase CRUD/auth integration; the Supabase migrations are prepared in a restricted `bluearc` schema with API access intentionally revoked. Review RLS and implement the runtime integration before storing customer, order, wallet, or payment data.

## Supabase
The owner's Supabase project is active. The migrations in `supabase/migrations/` create categories, products, orders, order items, and a wallet ledger only in schema `bluearc`. RLS policies are prepared, but the follow-up migration revokes schema/table access from API roles entirely; the schema is intentionally not exposed to PostgREST/GraphQL or used by runtime queries yet. This prevents accidental data/API exposure while the prototype has no auth or server workflows. Existing `public` tables are untouched. Before runtime integration, explicitly expose the schema only if needed, add least-privilege grants, generate/refresh TypeScript types, and review RLS. Keep any service-role key on the server only; never add it to client code, Vite-exposed variables, logs, or Git. The current Express/tRPC starter was initialized with Manus-managed MySQL; do not route BlueArc business data through that database by accident.

## TrueMoney Gift / Ang Pao
When the owner provides official API documentation and credentials, implement a server-side adapter. Confirm the official base URL, auth scheme, request/response fields, link/voucher validation, allowed amount/currency, status lookup, webhook signature/timestamp rules, idempotency behavior, and provider error mapping from the documentation. Do not assume any of these details. Keep provider secrets in protected server environment variables. Create a top-up request as pending; only a verified provider result or authorized admin action may add an append-only wallet ledger entry. Protect callbacks against replay and duplicate credit. Until then, retain the DEMO pending result and do not change balances.

## Game top-up
Use a separate server-side adapter for catalogue/denomination retrieval, player/server validation, job submission, status lookup, provider references, timeout handling, idempotency, and safe retry. Do not submit the same top-up twice when a provider response is unknown; first query the provider by the original reference. Keep non-secret diagnostic codes only, redact credentials and personal data from logs, and show the customer a readable status. No live request is made by this prototype.

## Mini-games and wallet
If real value is ever introduced, calculate outcomes and wallet changes on the server, use a secure random source, transact wallet debit/reward and prize-stock reservation atomically, store an odds snapshot and audit event, and explain the actual odds and rules before play. Do not enable real-money wagering or prizes exchangeable for cash until legal and policy requirements are reviewed.

## Environment and testing
Use separate protected development and production configuration. Keep `.env.example` to variable names/placeholders only. Add isolated tests for RLS/permissions, idempotency, ledger transitions, stock reservations, and provider timeout handling before enabling any real integration.
