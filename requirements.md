# BlueArc Digital Store — Product Requirements

## User request
Build a Thai, mobile-friendly single-store digital-commerce prototype inspired by the feature patterns of Rexzy, with original BlueArc branding and a dark-navy, white, and light-blue theme. Include a storefront, wallet/top-up concepts (including TrueMoney Gift/Ang Pao), game top-up, mini-games, and a viewable Admin area. The owner will provide provider APIs later. The owner explicitly chose Supabase for the application database, asked to restore their existing Supabase project, and asked for a new GitHub repository with the website uploaded.

## Current milestone and safety boundary
- This deliverable is a clickable DEMO, not production commerce.
- All wallet balances, product prices, order rows, dashboard metrics, top-up requests, game top-ups, game outcomes, and integrations shown in the UI are sample data.
- No charge, payment, TrueMoney redemption, provider request, or real wallet credit is performed.
- Demo top-ups and top-up requests stay pending/mock and must never appear successful at a real provider.
- The demo Admin route is intentionally viewable and is not authenticated. It must not imply that it secures a real admin system.
- Do not invent provider endpoints, credentials, API response formats, fees, signatures, or production odds.
- The requested Supabase project is the existing owner project `uoqlgwdkuqfkkgaqfqqy`; it was inactive and restoration was authorized. Do not write schema until it reports `ACTIVE_HEALTHY`.
- Keep the existing Manus-managed Git remote intact; the user requested a separate new private GitHub repository by default and an upload there.

## Storefront and interactive views
- Home page has branded navigation, announcement/demo notice, promotional hero, searchable/filterable digital product cards, product/category details, and visible controls for wallet, game top-up, mini-games, order history, and Admin.
- Wallet page/modal shows a sample balance, ledger-like history, and a TrueMoney Gift flow labelled DEMO; no interaction changes the actual displayed balance.
- Game top-up view collects game/player/server/denomination in demo-only form and displays a mock pending reference; no provider is called.
- Mini-games show sample rules, visible mock odds/eligibility notes, and a playful non-cash demonstration. No real wallet is debited and rewards have no monetary value.
- Order history displays sample statuses and details.
- Mobile layouts must remain usable at phone widths.

## Admin
- `/admin` provides a clickable dashboard with sample KPIs, orders, top-up queue, products/inventory, mini-games, member list, integrations, content/settings, and audit history.
- Admin navigation changes visible sections. Financial and integration controls stay demo-only; real auth, server-side RBAC, audit logging, and secret storage are future work.

## Supabase and provider integration
- Supabase is the intended application data store; do not silently substitute the template's managed MySQL for BlueArc business data.
- Keep the Supabase service-role key server-only; use RLS and least privilege before any persistent customer data.
- Do not connect TrueMoney Gift or game-provider APIs until the owner supplies their documentation and credentials. Provide a guide explaining which adapter points will be filled later.

## Delivery
- Run the WebDev preview and verify build/type checks and HTTP readiness.
- Create a new private GitHub repository (default for privacy), preserve the current Manus `origin`, and push the finished project to a separate remote.
- Do not publish/deploy the site publicly unless the owner separately asks.
