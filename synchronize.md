# synchronize.md — handoff log for the next agent

Read this first, then `Origin_Forge_Restaurant_Web_App_Codex_Plan.md`, `docs/architecture.md` and `docs/backend.md`.
Update this file after every function or frontend change: what changed, which files, how it was verified, what's next.

## Who does what

- Frontend (apps/web): ChatGPT and the repo owner. Backend (apps/backend): Claude.

## Current state (2026-12-22)

**Backend** covers the plan's Milestones 1-3, plus phone/counter orders, customer cancellation, limited stock,
a daily overview and customer search. 36 pytest tests pass. Field details are in `docs/backend.md`,
schemas in `packages/api-contract/openapi.json` (1.3.0).

**Frontend**: customer menu, builder, cart, checkout, tracking and accounts. The staff area is `Desk.tsx`
(orders, Accept & Print, tickets) and `Management.tsx` (menu, settings, zones, team, audit, reports), from commit 715c6a2.

## Backend ready, no screen yet (frontend to do)

1. New order form for staff: POST /admin/{branch}/quote, then POST /admin/{branch}/orders.
2. "Cancel my order" button on the tracking page when `can_cancel` is true: POST /tracking/cancel.
   Add a `customer_cancel` checkbox to the policy form.
3. `stock` field in the product form (send null, not "", for unlimited).
4. Today's overview screen: GET /admin/{branch}/overview.
5. Add date, payment (sales only), method and source filters to the order list.
6. Show a message from the error `code` (out_of_stock, closed, below_minimum, phone_required...).

## Frontend update (2026-12-25)

Desk.tsx uses orderSearch.ts for role-specific searches. Owners, managers and cashiers can search
by reference, customer name or phone. Other roles use reference only. staffText.ts provides
French and Arabic labels. Empty searches omit the filter. All 3 tests in tests/orderSearch.test.mjs
passed with Node. Missing npm dependencies blocked lint, typecheck, the full suite, build and browser checks.
Next, verify the inbox with sales and kitchen accounts against the seeded backend.

## Still missing

- Home sections (promotions, about, hours, contact, legal), PWA, frontend unit tests.
- Distance-based delivery fees and per-branch stock/availability.
- Production deployment, real email sending and a test on a real thermal printer.

## Staff API cheat sheet (all under /api/v1, session cookie + X-CSRFToken from GET /session)

- Login: POST /session {username,password}; logout DELETE /session. Staff must be `is_staff` + have a Membership.
- GET /admin/summary → branches (slug, membership__role).
- GET /admin/{branch}/orders?status=&payment=&reference=&start=&end=&page= (40/page).
- GET /admin/{branch}/orders/{uuid} (shape depends on role).
- POST /admin/{branch}/orders/{uuid}/actions with header Idempotency-Key (fresh UUIDv4 per action),
  body {action: accept|transition|payment|print|print-result, status?, reason?, kind?, attempt?, state?}.
- GET /admin/{branch}/orders/{uuid}/tickets/{customer|kitchen|final}.
- GET /admin/{branch}/reports?start=&end=, GET /admin/{branch}/export (CSV), GET /admin/{branch}/audit (owner).
- GET /admin/{branch}/overview, POST /admin/{branch}/quote, POST /admin/{branch}/orders (staff-entered order).
- Every error has a string `code`; bad input also has `fields`.

## Log

- 2026-12-17 (Claude): Read the repo and plan, wrote the gap list above. Verified locally: migrate, seed_demo,
  demo_staff, 25/25 backend tests pass. No code changed yet. Next: staff dashboard, starting with the order inbox.

- 2026-12-17 (Claude): **Staff dashboard v1** built and tested. NOT IN THIS REPO: it was never committed and
  the repo owner's Desk.tsx/Management.tsx (715c6a2) replaced it. Files named below exist only as uncommitted local work.
  - New `src/lib/staff.ts`: staff API client (CSRF + fresh UUIDv4 Idempotency-Key per action), types,
    FR/AR labels, `nextSteps()`/`canCancel()` mirroring `operations/workflow.py` (server stays authoritative).
  - New `src/components/staff/Dashboard.tsx`: tabs (À valider / En cours / Terminées / Toutes / Rapport),
    polling every 4 s + refetch on tab focus/online, new-order banner (deduped by order id, none on first load),
    optional beep after the employee enables sound, order detail per role (sales / kitchen / driver),
    Accept & Print (accept → print kitchen ticket → window.print() → "did it print?" → print-result),
    reject/cancel with mandatory reason form, status buttons, "Espèces reçues" (payment), reprint buttons
    for kitchen/customer/final tickets. Print failure shows "Commande acceptée — l'impression demande votre attention".
  - New `src/components/staff/PrintTicket.tsx`: thermal layout, width from the print attempt (58/80 mm),
    `@page` size, copy label on reprints, "not a fiscal invoice" line. Only element visible under @media print.
  - New `src/components/staff/Reports.tsx`: today's orders, completed sales, cash collected, cash due, top products,
    status counts, CSV export link (managers/owner only).
  - New `src/app/dashboard.css` (imported by `app/[lang]/admin/page.tsx`); `Staff.tsx` now renders the dashboard
    after login and shows the localized role.
  - New `e2e/staff.spec.ts` (FLOW_TEST=1): full accept → print → prepare → ready → complete → cash flow, and reject needs a reason.
  - Upgraded `next` and `eslint-config-next` 16.4.2 → 16.4.6 (16.4.2 has published advisories and `next build`
    refused to run); `npm audit fix` cleared a dev-only cross-spawn advisory. 0 vulnerabilities.
  - Verified on Linux: lint, typecheck, `npm test` 2/2, build, Playwright 7/7 (with Chrome channel), backend pytest 25/25.
    Not tested on a real thermal printer.
  - Next: menu manager (quick availability toggle, price edit, photo upload via /manage and /products/{id}/photo),
    then order archive filters, hours/zones/pause, team and audit.

- 2026-12-22 (Claude): **Backend extension**, built on commit 715c6a2.
  - Staff orders by phone, WhatsApp or counter: `orders/service.py`, `orders/inputs.py`, `operations/views.py`.
  - Customer cancellation while pending, off by default: `operations/workflow.py`, `Policy.customer_cancel`.
  - Limited stock: new `orders/stock.py`, `Product.stock`, `Order.reserved`. Returned on rejection or cancellation.
  - Overview, `q`/`method`/`source` order filters: `operations/views.py`.
  - Consistent error codes: new `config/errors.py`.
  - Products can be created without a photo: new `apps/web/public/food/placeholder.webp`.
  - Two migrations: `catalog/0002`, `orders/0003`. Run `python manage.py migrate` after pulling.
  - Verified on Linux with PostgreSQL 16: ruff, migration check, pytest 36/36, and on the unchanged frontend code
    lint, typecheck, `npm test` 2/2, build and Playwright 9/9 (demo preset). No screen uses the new endpoints yet.
  - Next: the frontend list above.

## Storefront update (2026-12-26)

Menu.tsx and menuItems.ts put available dishes first and support accent-insensitive French
and Arabic search. Reset clears both filters. store.css uses preset colors, scrollable
mobile categories and subdued unavailable photos. The existing 3D hero stays in place.
Five menuItems and orderSearch tests passed. Updated showcase.spec.ts for reset and ordering.
Registry DNS blocked npm ci. Run README checks with dependencies and verify mobile RTL,
keyboard focus, both presets and the sales/kitchen search split before merging.

- 2026-12-26 (Claude): Reviewed and tested the two frontend updates above (order search and menu).
  - Lint, typecheck, `npm test` 7/7, build and Playwright pass: 9/9 on demo, 6 passed and 3 skipped by design on second-demo.
  - Upgraded `next` and `eslint-config-next` 16.4.2 to 16.4.6 and ran `npm audit fix`: 0 vulnerabilities. The runs above used 16.4.6.
    Run `npm ci` after pulling.
  - Checked in Chrome in French and Arabic at 320, 375 and 1280 px, and order search with an owner and a kitchen account.
  - To improve: order search sends a request for almost every key typed, and keyboard focus is lost after "Voir toute la carte".
  - Next: error messages by `code`, then the rest of the frontend list.

## 2026-12-26 — Interactive burger, frontend 5f0a00c

HeroImage.tsx and burgerScene.ts load public/models/burger.glb only on request.
The photo remains until first render. The eight layers separate with camera
compensation. Drag or use Rotation for front and three-quarter views.
commerce.css handles the crossfade, touch controls and reduced motion.
Tests in tests/burger.test.mjs and e2e/motion.spec.ts cover asset structure,
lazy loading and download failure. Six focused Node tests passed and the
changed TypeScript transpiled. Sampled vertex projections fit the frame.
Registry DNS and missing dependencies blocked the full README checks.
Verify production build, mobile FR/AR, WebGL, cancellation, reduced motion
and the second preset with dependencies installed before approval.

- 2026-12-26 (Claude): Reviewed and tested the interactive burger above.
  - Fixed in burgerScene.ts: a type error that stopped `next build`, and the download limit is now 60 s instead of 20 s
    because the 3.3 MB model failed on a 1 Mbps connection.
  - Lint, typecheck, `npm test` 8/8, build and Playwright pass: 10/10 on demo, 6 passed and 4 skipped by design on second-demo.
  - Checked in Chrome (software rendering) at 1280, 412 and 320 px in French and Arabic: open, separate, rotate, back to photo, cancel.
    Not tested on a real phone.
  - Next: error messages by `code` (task 1).

- 2026-12-26 (Claude): The GitHub check failed on the burger commit: the 3D browser test ran out of time.
  - Cause: with slow frames GSAP stretched the 0.8 s separation to about 20 s, which would also affect slow phones.
  - Fixed in burgerScene.ts with `gsap.ticker.lagSmoothing(0)`. With 600 ms frames it now settles in under 3 s.
