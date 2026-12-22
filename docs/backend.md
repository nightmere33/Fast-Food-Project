# Backend integration checkpoint • 17 December 2026

Backend portions of milestones 2 and 3. The storefront and staff desk in apps/web use these endpoints. All paths below are relative to /api/v1. See [OpenAPI](../packages/api-contract/openapi.json) for the route inventory. Management bodies and some responses are generic there. The serializers and integration tests are authoritative for field details.

## Customer ordering

1. GET /session with cookies. Keep the returned masked csrf value in memory. Send X-CSRFToken and cookies with unsafe requests including guest POST. Refresh after sign-in. GET /storefront/centre for availability and policies. GET /catalog and /catalog/{slug}/choices for display data, variants, option slugs and min/max. Use media_url if present, otherwise image.
2. POST /checkout/quote with the cart below. Display snapshot values exactly. No client prices or discount inputs are accepted. An order with these ingredients is 1,900 DA plus 150 DA delivery. Named zones are explicit. Minimum, discount and free delivery thresholds use the original subtotal. Pickup omits zone and address. Weekly schedules use Africa/Algiers, Monday 0, inclusive opening and exclusive closing. Equal times represent 24 hours from opening. Closure dates override overnight service.
3. POST /orders with the same cart plus the opaque quote string and contact object. Generate one random UUIDv4 Idempotency-Key per confirmed intent. Reuse key and body through network retries. A 201 creates a pending order. A 200 is a replay. A 409 indicates a reused key with different data or a stale quote. Quotes last 300 seconds. Never auto-confirm a changed price. Validation errors return 400. Back off on 429.
4. GET /tracking with X-Order-Token from creation. Use a client-side URL fragment for sharing once frontend routing exists. Never put the token in query strings, logs or analytics. Only its hash is stored. Tracking expires after 30 days. A reference alone grants no access. GET /tracking/receipt after payment returns JSON. Append ?download=text for a bilingual-capable text download in the selected language. This is an operational receipt. Legal and fiscal review remains outstanding.

```json
{
  "branch": "centre",
  "method": "delivery",
  "zone": "west",
  "language": "fr",
  "items": [
    {"product":"double","quantity":2,"options":["regular","cheese","pickles"]}
  ]
}
```

Contact requires first, last and phone. Use a local ten-digit mobile number starting 05, 06 or 07, or its +213 equivalent. Include address for delivery. Optional email and notes. The duo requires one side and drink, such as combo-fries and combo-cola. The tenders product requires variant three or six.

WhatsApp is off by default. Set a branch's whatsapp to international digits without a plus. With checkout enabled, POST /whatsapp with X-Order-Token to share an existing order. When checkout is disabled, POST a cart for a preview and URL. No automatic sending or new order is created. Require explicit preview and confirmation in the UI.

## Customer sessions

POST /account/register or /account/login with username and password. DELETE /account/logout. GET /account and PUT /account with first, last, phone, addresses (up to eight strings) and favorites (product slugs). GET /account/orders returns the latest 100 owned records. GET /account/orders/{reference} returns history, optional final receipt and repeat_cart. Always requote. Guest orders are never linked by a matching phone or email. Set CUSTOMER_ACCOUNTS=0 to disable customer account access.

Email verification and recovery require configured mail. POST /account/mail/verify with email while authenticated and confirm-verify with the emailed code in that session. POST /account/mail/reset with username then confirm-reset with code and password. Codes expire in 15 minutes. No external messages are sent in demo mode.

## Staff

POST /session with username and password. Use /admin/centre as the branch prefix below. No branch membership means no operational access. New demo_staff users are owners for centre. Owner is a business role without Django superuser access.

- GET /orders?status=PENDING for polling. Page size 40. Filter with reference, status, payment, start, end and page. GET /orders/{uuid} for details. Kitchen sees only accepted and preparing work. Driver sees out-for-delivery addresses and phones. Sales roles see order details.
- POST /orders/{uuid}/actions with a fresh UUIDv4 Idempotency-Key per distinct action. Retry with the same key. Send action accept, transition, payment, print or print-result. Acceptance persists customer and kitchen snapshots. No physical printing occurs on order creation.
- Pending → ACCEPTED or REJECTED or CANCELLED. Accepted → PREPARING or manager cancellation while unpaid. Preparing → READY_FOR_PICKUP or OUT_FOR_DELIVERY according to method → COMPLETED. Use transition with status, and a mandatory reason for rejection or cancellation. No skipped states. Only cashier, manager or owner accepts and settles. Kitchen may prepare and mark ready or dispatched. Driver can complete dispatched orders. Settlement creates a separate paid final receipt, even after completion. Rejected and cancelled orders are void.
- GET /orders/{uuid}/tickets/{kind} with customer, kitchen or final. POST print action with kind before invoking the workstation dialog. The API returns attempt, width and copy. POST print-result with attempt and state unknown, failed or confirmed. Only the operator may attest physical success. Reprints use a fresh action key. Never re-accept to retry.
- Manager and owner can GET /reports?start=YYYY-MM-DD&end=YYYY-MM-DD and /export. Reports default to today in Algiers. Sales and product rankings use completed orders created in the interval. Cash received uses settlement date. Cash due includes pending orders. CSV excludes contacts and notes.
- Manager and owner use GET/POST /manage/{resource} and GET/PATCH/DELETE /manage/{resource}/{id}. Local resources are zones, hours, closures and policy (update only). Shared resources are products, categories, groups, options and variants. Multi-branch shared edits require owner. Use numeric foreign keys for management. The public order API uses slugs. Policy covers pause, checkout, pickup, delivery, instructions, fees/discount thresholds, receipt width, public identity, email and WhatsApp.
- POST /products/{id}/photo with multipart file. Accept static JPEG, PNG or WebP up to 5 MiB and 12 MP. Re-encode as WebP. DELETE detaches an image. Plan storage cleanup and backups separately.
- Owner manages /team with GET and POST (username, password, role), PATCH /team/{id} with role or DELETE to revoke. Roles are owner, manager, cashier, kitchen and driver. GET /audit returns the latest 200 management and order actions.

## Added on 22 December 2026

- **Staff orders.** POST /admin/{branch}/quote prices a cart without `branch`, then POST /admin/{branch}/orders records it with that `quote`, a `contact`, a `source` (phone, whatsapp or counter) and an Idempotency-Key. Owner, manager and cashier only. Only `contact.first` is always required. Delivery also needs phone and address. It works when web checkout is off, but not when the restaurant is closed or paused. The order starts as PENDING. The response includes `id` for later actions and `token` for the tracking link.
- **Customer cancellation.** POST /tracking/cancel with X-Order-Token and CSRF. Off by default, enabled with `customer_cancel` in the policy resource. Allowed only while PENDING, safe to repeat. Orders return `can_cancel` so the UI knows when to show the button. Errors are 403 cancel_disabled and 409 contact_restaurant.
- **Limited stock.** Products have an optional `stock` in the products resource. Null means unlimited. Orders take portions when they are created, and rejection or cancellation returns them. At 0 the product is shown as unavailable. A cart above the remaining quantity gets 400 out_of_stock. Stock is shared by all branches.
- **Overview.** GET /admin/{branch}/overview returns today's counts, all open orders, the oldest pending time and products with 5 portions or fewer. Money fields are present only for owner and manager.
- **Archive search.** GET /admin/{branch}/orders also accepts `q` (reference, customer name or phone), `method` and `source`. Kitchen and driver cannot use `q`.
- **Errors.** Every API error now has a string `code`. Bad input returns invalid_fields with the details under `fields`. CSRF failures from Django itself may still be HTML.
- **Products without a photo.** A blank `image` becomes /food/placeholder.webp, so staff can create a product and then upload its photo.

## Runtime boundaries

Run migrations before starting services. Keep DJANGO_SECRET_KEY stable and private. Demo fallback persists a local ignored key. Rotation affects sessions and tracking replay. Seed only in DEMO mode. Docker startup uses seed_demo --if-empty to preserve edits. Explicit seed_demo overwrites matching fictional records.

Order creation locks branch settings during revalidation. PostgreSQL advisory locks serialize duplicate keys. Staff actions lock the order and append unique status events. JSON snapshots deliberately preserve line, choice, policy and label history independently of editable products. Payments, receipts, print attempts and outbox rows remain relational.

For approved non-demo SMTP set MAIL_ENABLED=1, EMAIL_HOST, EMAIL_PORT, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD and DEFAULT_FROM_EMAIL. Enable emails in branch policy and run python manage.py deliver_mail, or --once on a schedule. Configure TLS. Retry up to six attempts and inspect unsent jobs at the cap. At-least-once delivery can duplicate mail after a transport timeout. No external delivery was tested.

## Remaining gates

Frontend integration, thermal layouts and real hardware, actual SMTP delivery, production proxy and distributed throttling, real-device tests and backup restoration remain unverified. Local rate limits use the immediate peer and can group visitors behind the proxy. Product availability is shared across this single-branch demo. Branch-specific overrides, advanced ingredient dependency graphs, map routing, online payments and automated printer bridges are outside this implementation. The two visual previews share one demo restaurant record. Client identity and branding must be aligned before rollout. No production deployment.
