# Origin Forge — Restaurant Web App
## Master product specification and Codex implementation brief

**Project:** Reusable white-label premium restaurant web application  
**Agency:** Origin Forge  
**Target market:** Fast-food restaurants and chains in Algeria  
**Status:** Approved product direction; architecture and initial demo are the next development phase.

---

# 1. Instructions to Codex

Act as a senior full-stack software architect, product designer, frontend motion specialist, QA engineer and DevOps engineer collaborating with two developers at Origin Forge.

Build an extensible, production-oriented foundation, not a disposable landing page. The first deliverable is a fully working demonstration restaurant with believable sample menu data, an original visual identity and an end-to-end ordering experience connected to a functional administration dashboard.

Before changing any files:
1. Inspect the repository, existing AGENTS.md files, dependencies, environment and conventions. Do not overwrite useful work.
2. Review this specification and identify genuine blockers or conflicting requirements. Record assumptions and architectural decisions in versioned documentation. Ask only about decisions that materially block progress.
3. Propose a phased implementation plan, folder structure, ER diagram, API boundaries, design direction and test strategy.
4. Verify supported dependency versions and official documentation; pin versions and lockfiles. Avoid experimental dependencies without a concrete benefit.
5. Implement in small, testable vertical slices. Start with Milestone 0, then deliver Milestone 1. Do not attempt to build every advanced feature in one enormous change. Keep the repository runnable throughout, and report completion evidence and remaining work at each checkpoint.

Use AI-generated or properly licensed original demo food imagery; never copy brand assets, website layouts, copyrighted photographs or source code from reference restaurants. Never represent demo prices, sales or restaurant data as belonging to a real client. No secrets in Git. No production deployment, purchasing services or client onboarding without explicit authorization.

# 2. Product vision and commercial model

Build a full-stack web app designed to showcase food beautifully and convert visitors into customers. A visitor should feel the appeal of the food, find a meal quickly, personalize it and complete an order in a few simple steps. A restaurant should receive, accept, print and fulfill that order through a straightforward administration interface.

Origin Forge will sell customized, independently hosted restaurant websites. Each client can have their own domain, logo, typography, colors, food media, menu, business rules, employees and customer records. Use the shared foundation repeatedly rather than building unrelated systems for every client.

- No public directory or marketplace; no cross-restaurant carts or shared customer accounts.
- No percentage deducted from restaurant sales.
- Dedicated client deployment by default; no giant shared production database in the first release.
- One-time project/setup price plus optional annual or monthly maintenance, hosting and support, as defined in individual contracts.
- Show a working fictional demo on mobile and desktop before selling.
- After contract and deposit, adapt the theme and configuration, connect the client's domain, import menu data, configure operations, test the actual printer on site and train staff.
- Dedicated native Flutter apps are potential paid extensions, not part of this release.
- Do not develop billing or marketplace features for Origin Forge now; agency invoicing and contracts remain separate.

# 3. Technical stack and rationale

Use a boring, reliable modular monolith with isolated frontend and backend applications. Recommended stack (confirm compatibility before implementation):

| Layer | Technology and use |
| --- | --- |
| Public web app and admin UI | Next.js App Router, React, TypeScript strict mode |
| CSS | Tailwind CSS plus CSS custom properties; accessible headless primitives where useful |
| Design system | Semantic tokens, reusable variants and configurable section registry |
| Motion | GSAP + ScrollTrigger for choreographed storytelling; lightweight CSS for simple interactions; optionally Motion for isolated component transitions, never duplicate control of the same animation |
| 3D | Three.js via React Three Fiber and Drei, behind a lazy-loaded feature flag |
| Forms | React Hook Form + Zod for UX; server remains authoritative |
| Data fetching | Server rendering for public content; TanStack Query for interactive administrative data and mutations if justified |
| Local cart | Small Zustand store or equivalent, persisted only for non-sensitive cart data; validate with backend |
| Backend | Python + Django + Django REST Framework, modular domain apps |
| Database | PostgreSQL; transactional writes and database constraints |
| Authentication | Django sessions and secure same-origin cookies, CSRF; staff/customer permissions separated. Avoid browser localStorage tokens |
| Realtime | Initially reliable short polling (e.g. 3–5 seconds for the active order inbox); add Django Channels/Redis WebSockets if low-latency demand justifies them |
| Jobs | For reliable emails/notifications, transactional outbox with retry worker; adopt Redis/Celery as workload warrants |
| Media | Local development uploads; production object storage or dedicated persistent media with backup, optimized image variants; provider adapter |
| Delivery location | Optional map/geocoding/routing provider abstraction; manual zones work independently of map services |
| API documentation | OpenAPI schema, generated TypeScript types/client where practical |
| Tests | pytest + pytest-django; Vitest and Testing Library; Playwright end-to-end |
| Infrastructure | Docker Compose, reverse proxy, HTTPS, PostgreSQL, Linux VPS (e.g. Hostinger), CI through GitHub Actions |
| PWA | Manifest, installable experience where supported, optional offline menu shell; no offline order submissions presented as successful |
| Observability | Structured logs, error capture, health checks and privacy-aware metrics; configure per deployment |

Keep the backend the business-rule authority; Next.js must not independently calculate trusted totals or manipulate database records. Use a single public origin per restaurant, reverse proxy /api/ to Django, and serve the UI at / and /admin. Put Django's internal administration on a protected separate route if needed; it is not the main restaurant dashboard.

Do not introduce Kubernetes, microservices or paid APIs just to demonstrate technical complexity. The stack should be realistically maintainable by two developers.

# 4. Reusable architecture — critical requirement

Architecture has three layers:
1. **Business core:** catalog, modifiers, checkout, policies, order state, staff roles, notifications, receipts and reports.
2. **Presentation engine:** semantic components, templates, section renderer, animations and variant registry.
3. **Restaurant instance:** validated configuration, brand assets, menu data, capabilities, price policies and deployment secrets.

A single Git repository is the source of truth. Avoid copying and editing a whole repository for each client; keep shared releases, client settings and client-specific extension components separate. Deploy per restaurant using the same versioned images/code with independent database, credentials, media, domain and settings. A bug fix must be available to every client without manually merging dozens of forks. A restaurant chain may support multiple branches inside its own instance, with branch permissions, availability and hours. Include the branch model from the start but demonstrate one branch first.

Suggested monorepo (adapt if existing project differs):

    apps/
      web/
        src/
          app/
            (storefront)/
            (admin)/admin/
          components/
            ui/
            storefront/
            admin/
          features/
            catalog/ cart/ checkout/ tracking/ auth/ staff-orders/
          themes/
            tokens/ sections/ presets/ motion/
          lib/
            api/ validation/ i18n/ config/
      backend/
        config/
        apps/
          restaurants/
          accounts/
          catalog/
          delivery/
          orders/
          payments/
          receipts/
          notifications/
          audit/
        tests/
    packages/
      api-contract/
      restaurant-config/
    restaurants/
      demo/
        brand.config.json
        media-manifest.json
        seed-data/
      second-demo/
        brand.config.json
    infrastructure/
      compose/
      proxy/
      deploy/
    docs/
      architecture.md
      requirements.md
      design-research.md
      design-system.md
      api.md
      order-lifecycle.md
      deployment.md
      printer-setup.md
      testing.md
      decisions/
    .github/workflows/
    .env.example
    README.md
    AGENTS.md

Validate configuration with a schema, default values and migration/version management. Separate visual config from mutable business records. The dashboard edits safe business fields, menus, opening hours and permitted brand controls; repository versioned themes control deeper layout choices. Never store client secrets in brand JSON.

Support configuration of:
- Logo, favicon, restaurant identity, contact details, social links and SEO metadata.
- Colors, typography, spacing, radius, shadow, imagery, light/dark surfaces and density.
- Home-section order, layout variants, product cards, menus, promotions, hero style, mobile navigation and details layout.
- Motion: none/subtle/cinematic, per-section intensity, 3D/media enablement and fallback.
- Language and direction: French and Arabic (RTL) as primary launch targets, English optional. Translate UI labels, support localized product content, use proper number formatting and no hardcoded user-facing strings.
- Capabilities: online checkout, WhatsApp order channel, guest/customer accounts, pickup, delivery, optional branch selection, special instructions, email receipts, receipt/kitchen ticket formats; future online payment disabled by default.
- Business settings: currency DZD, Africa/Algiers timezone, contact number, hours, minimum order, delivery fees, discounts, tax settings where applicable.

Create two demo brand presets with clearly different typography, colors, visual composition and animated hero treatments, sharing the same business logic. The second preset proves reuse; it is not a second product implementation. A theme change must not affect carts, order handling or security.

# 5. Reference study and design research

Before design implementation, create docs/design-research.md. Use public official references, inspect actual available pages, record access date, region, evidence and limitations. This is a research task for the implementation agent, not a claim that a full live audit has already been completed.

| Reference | What to investigate and adapt as a principle |
| --- | --- |
| https://www.mcdonalds.com/us/en-us/full-menu.html | Menu taxonomy, visual consistency, discoverability, product details |
| https://www.kfc.co.uk/our-menu | Food photography, sharing meals, bundles and promotion hierarchy |
| https://www.bk.com/ | Bold brand character and pickup/delivery ordering entry |
| https://www.dominos.com/ | Product builder, progress through ordering, topping/size customization |
| https://www.chipotle.com/ | Step-based modifier selections, ingredient choices |
| https://www.fiveguys.com/ | Personalized toppings and burger customization |
| https://www.shakeshack.com/ | Food imagery, editorial brand voice, menu presentation |
| https://www.wingstop.com/ | Flavor-oriented browsing and meal/group selection |

Inspect desktop and mobile where accessible. Audit hero composition, navigation, menu cards, food presentation, customization, cart, checkout, feedback and accessibility. Examine relevant publicly accessible Algerian restaurant flows if available; do not assume international flows fit Algeria. Research food photography and online sensory perception with credible studies when available; distinguish evidence from artistic hypotheses. Capture links and observations, not copied visual assets. If tools/network prevent a live audit, document that limitation rather than fabricating results.

Generate original moodboards/storyboards and design two distinct visual concepts. Use patterns from references, not exact proprietary designs. Key product principle: make the food desirable, then minimize friction between desire and order.

# 6. Cinematic storefront and art direction

A fictional brand (working name: Ember & Bun; changeable) will serve as the initial sample. Original visual direction: charcoal/cream, burnt orange accent, warm studio lighting, dramatic editorial typography, juicy smash burgers, crisp fries, fried chicken, chilled drinks. Avoid template-looking generic dashboards and random animation.

- Hero: strong headline, one primary Order CTA, visible high-quality food shot. Optional premium scene with ingredient layers assembling or rotating subtly, accent lighting, seasoning detail, and scroll-triggered transitions. Reserve dimensions to prevent layout shifts.
- Product photography: high-detail food textures, believable ingredients and proportions, purposeful lighting, appetizing framing, consistent color grade, transparent/neutral-background product cutouts where useful. For real clients, use their actual food photos or approved accurate assets; avoid misrepresenting the menu.
- Menu: category chips, search, visual cards with real prices, visible unavailable states, quick add for simple items, direct access to product builder for customized items.
- Specials: signature meals, combo/promotion sections, configurable deals; explain actual terms without fake urgency or ratings.
- Food storytelling: optional macro shots, lightweight video or scroll-driven ingredient reveal; motion supports the product rather than blocking browsing.
- Use optimized WebP/AVIF images, responsive sizes, poster frames, compressed GLB/glTF models and textures only where needed. Generate/source an actual 3D model before promising interactive 3D; a layered 2D scene with depth and motion is an excellent fallback.
- Keep checkout and employee dashboard calm, responsive, predictable and highly readable. No heavy 3D in checkout/admin.
- Mobile-first, intentional desktop layouts, touch-friendly controls, accessible contrast, keyboard support, focus visibility, screen-reader labels, localized RTL, and reduced motion. Do not hijack scrolling or autoplay intrusive sound.
- Core ordering must work on slow networks and devices with WebGL disabled. Lazy-load 3D and nonessential animated components after main content; cap device pixel ratio, stop inactive render loops, dispose resources.
- Production targets: LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at the 75th percentile when field data exists; measure locally with Lighthouse and real midrange mobile devices on throttled networks. Treat these as targets, not already achieved metrics.
- Design and test the longest product name and labels in French/Arabic, larger text, empty/error/loading states, and narrow viewports.

# 7. Customer-side routes and experience

Public routes (localized routing strategy decided early):
- Home / promotions
- Menu with filters and category navigation
- Product details / customization (modal or dedicated route; deep-linkable when useful)
- Cart
- Checkout
- Order confirmation and secure order tracking link
- About, locations/hours, contact and configurable legal/privacy info
- Optional sign-up/login, profile, saved addresses, favorites and order history

Guest checkout is the default. Never require account creation to browse or order. Offer sign-in for pre-filled details and order history, not a blocking registration step. Offer account creation after successful checkout without linking old orders based solely on an unverified phone or email. Verify account identity, use secure password reset and throttle authentication. Email is optional for guest orders unless an explicit client setting requires it; provide downloadable receipt/confirmation and tracking link even without email. Avoid pretending SMS is free or already integrated.

Customer flow:
1. Open restaurant website; see featured food and navigate to menu.
2. Select item, choose size, toppings, sauces, spice level, extras, sides, drinks or combo components.
3. Add to cart; change quantities, edit individual customization, remove items and view subtotal.
4. Select pickup or delivery when enabled.
5. Provide name (first and last), Algerian phone number; optional email; delivery address, zone, landmark/map pin if supported, and optional instructions. Account details prefill but remain editable. Pickup does not require an address.
6. Obtain a fresh backend quote (availability, hours, modifier validity, delivery eligibility and total). Show item subtotal, discounts, delivery and any applicable disclosed fees before confirmation; payment initially cash.
7. Confirm order once. Create unique reference, snapshot the full order, show a tracking link and confirmation. Clearly state that the restaurant must accept the order; do not promise an unconfirmed time.
8. Receive updates as restaurant moves the order through fulfillment. Display final receipt once appropriate; if supplied, send email confirmation and receipt through a reliable background job.

Handle back navigation, deleted items, changed prices, closed restaurant, stale quote, unavailable ingredients, invalid address, server failures, duplicate clicks, slow connectivity and lost responses without creating duplicate orders. Persist cart contents across refresh, not addresses or phone numbers in localStorage.

# 8. Menu, customization and pricing

Build a real relational catalog, not a static demo JSON menu. Owners manage categories, products, images, descriptions, base price, variants, availability, ordering and featured status. Products support reusable modifier groups and options with optional branch-specific availability.

Examples:
- Size: Small, Medium, Large (exactly one, required).
- Spice: Mild, Hot, Extra Hot (at most one).
- Add-ons: extra cheese, meat, sauce (0–N, paid or free, quantities limited).
- Exclusions: no onion, no tomato, no pickles (explicit free choices).
- Combo: choose one side and one drink, upgrades may cost extra.

Model min/max choices, required/default selections, incompatible choices when needed, quantities and availability. Only implement sophisticated dependency graphs if needed by actual menus. Support product variants rather than storing every combination as a separate item. Initial stock control is availability flags and optional limited item quantity; detailed ingredient inventory and recipe deduction are later extensions. Never sell unavailable options as valid.

Use Decimal/fixed precision in backend and database; serialize amounts as decimal strings or a documented integer minor-unit format. Never trust client-side prices, floating point money totals or arbitrary client-supplied discount amounts. Use DZD throughout. Centralize rounding rules and whether amounts include applicable tax; do not invent Algerian fiscal rates.

Example (fictional demo data): burger 700 DA + cheese 100 DA + fries 200 DA = 1,000 DA; delivery 150 DA yields 1,150 DA. Show free choices as free. Quantity 2 multiplies that item configuration, not delivery fee. Each order stores immutable product names, variant/modifier labels, quantities and unit prices as of purchase, and the applied delivery and discount rules. Menu changes must not rewrite historical orders.

# 9. Delivery/pickup engine

Restaurant config determines channels, hours, pickup instructions, service areas, minimum order, estimated time (not a guarantee), free delivery and fees. Support:
- Pickup: no delivery fee.
- Delivery by manually maintained named zone/neighborhood, fixed or tiered fee.
- Optional route-distance calculation from restaurant/branch to the validated address or pin. Example: 0–5 km = free; >5–8 km = 150 DA; >8–12 km = 250 DA; >12 km = unavailable. All values are fictional and configurable.
- Free delivery above a configurable subtotal, if eligible.
- Optional fixed/percentage order charges only if restaurant config allows and they are displayed before confirmation.

Define zone/rule priority deterministically, validate non-overlapping tiers, distinguish straight-line radius from road distance, never claim one is the other. When an applicable distance rule cannot be resolved (provider failure, unsupported address), offer manual zone selection if explicitly configured, or request pickup/contact instead of silently making delivery free. Do not trust client-calculated distances; backend produces a quote, records provider/method/rule and revalidates on order create. Route provider costs/geographic coverage and data policy must be checked before enabling. Manual zones allow a fully working MVP without paid maps. Manual override requires staff permission and audit trail.

# 10. Order engine and database

Design an ER diagram and migrations. Suggested entities (adjust names to repository conventions):
- RestaurantSettings, Branch, OpeningHours, Closure, BrandSettings
- User, CustomerProfile, SavedAddress, StaffMembership, Role
- Category, Product, ProductTranslation, ProductMedia, ProductVariant
- ModifierGroup, ModifierOption, ProductModifierGroup, availability records
- DeliveryZone, DeliveryRule, Promotion (simple promotion if required)
- Order, OrderItem, OrderItemModifier, OrderStatusEvent
- PaymentRecord (cash in MVP), Receipt, PrintAttempt
- NotificationOutbox, AuditEvent, IdempotencyRecord

Orders use internal UUIDs plus immutable human-friendly order references unique within the restaurant/branch (e.g. EB-20261217-0001). Generate reference safely under concurrency with DB constraints. Never use sequential public references as the sole proof of access; order tracking uses high-entropy secret tokens, protected data, expiry/renewal policy and rate limiting, with tokens hashed at rest where appropriate. Customer account access checks ownership.

Document a strict server-side state machine:
    PENDING -> ACCEPTED or REJECTED or CANCELLED
    ACCEPTED -> PREPARING (or authorized cancellation)
    PREPARING -> READY_FOR_PICKUP / OUT_FOR_DELIVERY (based on fulfillment method)
    READY_FOR_PICKUP / OUT_FOR_DELIVERY -> COMPLETED

Define permitted cancellations, skipped intermediate states only if operationally justified, and terminal behavior. Keep fulfillment state distinct from payment state (cash due, paid, void/refunded as applicable); cash settlement is explicitly recorded by authorized staff, not automatically marked paid at acceptance. Reason fields for rejection/cancellation; append history with actor/time. Use transactions and row locking/optimistic concurrency for simultaneous staff actions. Create order and any outbox records atomically. Idempotent order submission and accept operations; frontend retries reuse the same key; same key/different body is rejected. Initial order is pending and must appear in the admin inbox. Handle customer self-cancel policy as configurable; default request/contact after acceptance.

Customer visible tracking: accepted, preparing, ready/on the way, completed or rejected/cancelled, with no private staff details. Guest receipt and tracking endpoints must expose minimal information.

# 11. WhatsApp ordering

Both website checkout and WhatsApp should be configurable per restaurant. Website checkout is the default and is the authoritative order workflow. WhatsApp optional:
- Format a properly URL-encoded order summary with product details, quantities, modifiers, quoted amount, pickup/delivery and order reference if an order exists.
- Provide an explicit user action opening WhatsApp using the configured business number. Never silently send personal information; show the summary and explain what will be sent.
- Allow WhatsApp-only restaurant mode: send draft summary and state confirmation happens in chat. Do not show a site order as accepted/successfully sent merely because a WhatsApp tab opened.
- In site+WhatsApp mode, use a single existing website order reference when sharing; prevent duplicate creation and avoid counting unsubmitted drafts as sales.
- Owner may record manual/phone/WhatsApp orders via the dashboard if implemented, clearly mark source. No paid WhatsApp Business API needed initially; integrate separately only with client approval.

# 12. Restaurant management dashboard

Build a functional staff web app, not merely Django's generic admin. Desktop/tablet-first for efficient order handling, responsive enough for mobile.

Roles: owner/admin, manager, order/cashier staff, optional kitchen-only and delivery staff. Define a permission matrix; branch scope for chain staff. Protect API endpoints, not just navigation links. Owner can manage users; avoid exposing revenue/PII unnecessarily.

Screens:
- Overview: today's orders, completed orders, cash collected vs due, accepted/pending count, sales summary (define date and order-status filters).
- Live order inbox: new-order visual indicator, optional audio after employee enables sound, latest pending orders, order detail, modifiers and notes, source, fulfillment, amount, payment status.
- Accept and Print, reject with reason, progress order, mark cash received, reprint.
- Order archive: search by reference, date, status, payment and permitted customer details; pagination and CSV export with permission/privacy safeguards.
- Menu manager: categories, products, prices, variants, media, modifier groups, quick availability toggles and promotion settings.
- Restaurant operations: branch/hours/exception closures, pause ordering, delivery zones/tiers, minimum order, pickup instructions, WhatsApp/contact, receipt settings.
- Staff management, roles and audit history.
- Selectable visual/brand settings only within safe schema; preview before publishing.
- Basic reporting: top ordered products, order volume, total sales, fulfillment breakdown and date filters. Avoid fake metrics; derive from real demo database and label definitions.

Use polling initially with persisted server data and reconnect; optionally realtime events later. Refetch after reconnect and avoid duplicate notification sounds by event/order identity. If browser audio is blocked, visual notification still works. No assumption that an unopened browser will sound or receive reliable push notifications.

# 13. Thermal printer integration — must-have

Local restaurants use 58 mm and 80 mm receipt printers, often connected to a Windows PC via USB or network. Actual printer models, drivers, ESC/POS capabilities, Arabic glyph support, and connection type must be discovered with each client before claiming compatibility.

Required workflow:
1. Pending order appears in inbox and alerts staff.
2. Employee reviews details and presses **Accept & Print**.
3. Backend validates state and accepts once, persists receipt/ticket snapshot, returns print-ready data. No automatic printing when a customer orders.
4. Print on the workstation through configured method.
5. Staff can retry/reprint without accepting order twice or changing its reference; log who attempted reprint and when.

Two templates: customer receipt and kitchen ticket. Configurable paper width, readable typography, optional logo/QR, no unnecessary graphics. Customer receipt: restaurant name/branch, order reference, local timestamp, itemized quantity, unit/item prices, modifiers, subtotal/discount/delivery/total DZD, payment method/status and relevant business details. Kitchen ticket: prominent order ref, pickup/delivery, items/modifiers/exclusions, notes, date/time, quantities; only necessary customer information. Fiscal invoice requirements must be confirmed with the restaurant/accountant before legal invoicing claims. Print draft/order ticket at acceptance, record final payment and produce final customer receipt upon settlement as appropriate. Never label unpaid order paid.

Phase 1: workstation-installed printer driver; print-specific route/layout with @media print and 58/80 mm sizing, standard browser print dialog (window.print()). Trigger from employee interaction; test browser popup restrictions; print styles exclude page chrome. Staff selects printer/driver settings. Ordinary website code cannot reliably detect every local printer or silently print to it, nor confirm paper was actually printed.

Phase 2: optional local printing bridge (evaluate QZ Tray or an original authenticated local service, with Windows installer, actual printer support, licensing and signed/trusted requests). Define a PrintAdapter interface now, but implement one validated path first. Local service must restrict origins, devices and commands; never expose a raw-print unauthenticated endpoint to the internet. ESC/POS text and raster fallback for Arabic if required; confirm cutting and paper width on hardware.

Track attempted/unknown/confirmed-by-operator/failed states accurately; a browser dialog closing is not proof of physical print. Acceptance and printer outcome are separate. If print fails, show "Order accepted — printing needs attention" and permit deliberate retry/reprint with copy label if desired. Prevent repeated print calls from double clicks; never promise mathematically exact once-only physical printing when a timeout leaves hardware outcome ambiguous. Real hardware acceptance test (both widths if supported) before paid rollout.

# 14. Payments, receipts and notifications

Cash-only MVP: cash on delivery or cash at pickup. Configure methods by restaurant. No storage of card details. Structure PaymentRecord/provider interface so future integration with local online payment services (CIB/Edahabia providers or others approved by client) can be added with a hosted secure checkout, verified webhooks, idempotency and reconciliation; do not implement or activate it now.

Provide digital order confirmation and printable/downloadable receipt (PDF if needed); registered customers can access their own receipts, guests use protected access. Emails optional: configure transactional provider, templates in selected language, background retries, privacy-safe contents, no payment status misrepresentation. Failed email must not roll back order. Keep fiscal numbering/config and official invoice support subject to business/legal requirements, distinct from an operational order ticket.

# 15. API, security and reliability

Version REST API, document schemas and errors. Example endpoints (exact paths may change):
    GET /api/v1/storefront/config
    GET /api/v1/catalog/categories
    GET /api/v1/catalog/products
    POST /api/v1/checkout/quote
    POST /api/v1/orders
    GET /api/v1/tracking/{opaque-token}
    GET /api/v1/account/orders
    GET /api/v1/admin/orders
    POST /api/v1/admin/orders/{id}/accept
    POST /api/v1/admin/orders/{id}/transition
    POST /api/v1/admin/orders/{id}/payment
    GET /api/v1/admin/orders/{id}/receipt
    POST /api/v1/admin/orders/{id}/print-attempts
    CRUD /api/v1/admin/catalog/... and /admin/settings/...

API returns field-level validation errors and consistent codes. Use backend permissions, CSRF on mutations, same-origin sessions, HTTPS, secure/HttpOnly appropriate cookies, strong password hashing, optional staff MFA, rate limits for login/guest order/tracking, input constraints, safe upload validation, and XSS protections. Prevent fake orders via rate limiting and configurable verification/manual acceptance; optional OTP later with a paid provider. Limit sensitive records to authorized roles and own restaurant instance; no PII in logs, analytics or demo seed. Avoid putting personal data into URLs beyond opaque tokens; redact access logs for tracking routes. Assess privacy and local requirements with clients, configure retention and deletion procedures.

Staff order actions audit actor, time and state changes. Use separate production secrets, least-privilege DB users, encrypted backups, restore drills and health checks. Set dependency scanning, linting, CI and staging; do not use development settings in production. Handle duplicate checkout, unavailable stock, concurrency, webhook events if later enabled, and service outages with truthful feedback.

# 16. Deployment and client onboarding

- Local Docker Compose starts web, API, PostgreSQL, and required workers/services; provide documented commands, migrations and idempotent demo seed. Optional Redis only when used.
- Staging and production: separate environment, database credentials, domain and persistent media per client. Reverse proxy routes frontend/API and HTTPS. DNS/Cloudflare optional; no public DB ports.
- Automated CI: backend lint/type checks/tests, migrations check, TypeScript/lint/unit tests, production build, Playwright smoke tests. Document release tags and rollback including safe DB migrations.
- Backups: database and media; define retention according to contract; periodic tested restoration; never claim backups exist without configuration.
- Onboarding checklist: domain, logo, brand palette, actual menu/photos, modifier/price setup, business details, opening hours, delivery rules, phone/WhatsApp, languages, staff and permissions, printer model/setup, receipt wording, mobile performance, end-to-end test, training and handover.
- Maintain shared version updates across instances through a deployment script/config manifest. Run migrations safely, deploy to staging then roll out with backups. Individual clients may have distinct configuration; avoid unmaintainable forks.
- Estimate VPS capacity and cost based on actual measured workloads, media traffic and required isolation. Consolidating small clients on a server may be reasonable, but enforce resource limits and separate credentials; move large clients to dedicated infrastructure as needed.

# 17. Development roadmap and acceptance criteria

## Milestone 0 — Architecture, research and design
Deliver architecture/ERD, domain decisions, initial repository inspection, documented stack versions, research audit, two original visual concepts, navigation flows, printer plan, and prioritized backlog. Document assumptions and blockers. Keep decisions explicit.

## Milestone 1 — Foundation and initial showcase (start here)
Bootstrap the repository, lint/types/tests, Docker dev environment, Next + Django/DRF + Postgres, migration/seed, API docs, base design tokens, two brand presets, original demo home and menu (real database-backed products, initial category filter and responsive cards), a lazy-loaded motion hero with static fallback, basic admin shell/auth. Establish French/Arabic infrastructure including RTL and a documented seed process. Prove one API path and one E2E smoke test. No fake admin functionality or hardcoded product-only storefront presented as complete.

## Milestone 2 — Complete customer order slice
Product variants/modifiers, cart, server quote, manually configured delivery zones and pickup, guest checkout, unique orders with snapshots/idempotency, confirmation/tracking, optional accounts and repeat-order convenience, WhatsApp configuration. Ensure prices, validation and disabled features behave correctly.

## Milestone 3 — Operational restaurant dashboard
Staff permissions, order inbox, notification, Accept & Print, rejection/fulfillment status, print attempt/reprint, thermal 58/80 mm layouts, cash settlement, menu/modifier CRUD, operational settings, order history and basic reporting. Test on actual hardware before claiming production support.

## Milestone 4 — Cinematic polish and demo readiness
Refine media/art direction, advanced but optional 3D scene, animations, adaptive performance, French/Arabic translations, PWA enhancements, cross-device and accessibility QA, second brand demonstration, seeded demo scenarios. Ready-to-show demo includes the customer side and fully functioning staff order handling.

## Milestone 5 — Client-ready rollout
Staging/prod deployment automation, monitoring/backups/restore test, security/performance review, verified printer installation, client onboarding and real menu, document operational instructions. Distance routing, localized emails/PDF and enhanced brand controls if required. Go live only after client acceptance and hardware/operations validation.

## Future only, client-driven
Dedicated Flutter app using existing API, online payments, printer bridge/direct printing, advanced inventory/POS integration, multi-branch enhancements, loyalty, coupons, SMS, route delivery tracking. No marketplace or commission system.

# 18. Essential automated and manual checks

Test with seeded realistic data; at least 4 categories, 20 products, mixed sizes, required and optional modifier groups, paid/free toppings, unavailable items, a promo/featured item, and configured delivery zones. Use an idempotent seed command and a safe development-only staff account mechanism.

Acceptance scenarios:
- Guest visits mobile UI, customizes burger, dinner combo and drink; checks out without account, sees correct totals and secure order reference.
- Existing customer signs in, details prefill, edits data, sees their own order history only.
- Required modifier missing, invalid combination or item unavailable: backend rejects clearly.
- Price changes after cart/quote: user reviews new authoritative quote before creating order; old accepted orders retain snapshots.
- Pickup free; delivery inside a free zone, paid zone, out-of-range and boundary correct; route provider failure handled if applicable.
- Double-submit/retry creates a single order; concurrent employee accepts handled safely.
- New order visible in dashboard, staff clicks Accept & Print, receipt layout correct, printing failure doesn't undo acceptance, reprint does not create new order.
- Kitchen marks preparing, ready or out for delivery, then completed; customer tracking reflects status; invalid transitions rejected. Cash settlement remains independent.
- Email absent/no account: confirmation and tracking still usable. Email provider failure doesn't lose order.
- WhatsApp mode sends/opens valid draft intent, no false confirmation.
- Guest cannot enumerate orders or view admin data; customer cannot access another account; staff/branch permissions enforced.
- Closed or paused restaurant cannot accept a new order except deliberately configured scheduling (not MVP default).
- Two distinct theme presets render from the same core without changes to order logic, menu or database schema. Arabic RTL works, mobile cart and checkout fit, reduced motion and no-WebGL fallback work.
- Build and test in CI, measure performance under throttling, check keyboard accessibility. Conduct real printer and deployment tests, including backup/restore.

# 19. Definition of done and handoff

At each milestone: update README/docs, run relevant tests/build, include exact commands and summarized results, explain changed files, decisions/trade-offs, known limitations and next steps. Do not claim features work or are production-ready without evidence. Clearly mark stubs and feature flags. Keep committed demo data separate from real restaurant data and provide reset instructions for demo environment only.

Initial request to Codex: **Start Milestones 0 and 1.** Produce architecture and implementation plan first, then implement a clean runnable foundation and polished initial demo home/menu backed by Django/PostgreSQL. Use a reproducible setup, commit-ready structure, two themes and actual tests. Defer full checkout, full operations and production deployment to subsequent milestones; don't sacrifice architecture or functionality for a flashy screenshot. At the checkpoint, show how to run the demo, what was verified and what is next.

# 20. Technical references

- Next.js App Router: https://nextjs.org/docs/app
- Next.js lazy loading: https://nextjs.org/docs/app/guides/lazy-loading
- Django: https://docs.djangoproject.com/
- Django REST Framework: https://www.django-rest-framework.org/
- PostgreSQL: https://www.postgresql.org/docs/
- GSAP: https://gsap.com/docs/v3/
- Three.js: https://threejs.org/docs/
- React Three Fiber: https://r3f.docs.pmnd.rs/
- Browser printing: https://developer.mozilla.org/en-US/docs/Web/API/Window/print
- PWA: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- Web performance: https://web.dev/vitals/
- Playwright: https://playwright.dev/docs/intro

These are primary documentation starting points, not assertions that every listed library/version has been tested together. Confirm runtime compatibility, licenses and actual device support during implementation. Brand audit is an explicitly pending deliverable.
