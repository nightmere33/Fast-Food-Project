# Architecture record • M0 • 2026-12-17

Only the master plan existed. No Git metadata, AGENTS, dependencies or application conventions. Windows, Node 24.16, Python 3.14, PostgreSQL 17.4 outside PATH. Docker absent and shell registry access blocked. No deployment. Specific milestone limits govern the broader end-to-end vision.

## Boundaries

One versioned modular monolith per restaurant, one database and media namespace per deployment. Branches share a catalog initially. Use immutable image tags and independent secrets. No marketplace or shared accounts. apps/web serves /fr and /ar, admin and a same-origin /api proxy. apps/backend owns data and sessions. restaurants holds versioned visual presets and fictional seed inputs. Keep mutable operational data in PostgreSQL. Validate JSON and reject unknown versions before rendering. Migrate presets explicitly alongside releases. No CSS or executable client code in JSON.

```mermaid
erDiagram
 Branch ||--o{ DeliveryZone : serves
 Category ||--o{ Product : contains
 Product }o--o{ ModifierGroup : offers
 ModifierGroup ||--o{ ModifierOption : defines
 User ||--o{ Session : authenticates
 Branch ||--o{ StaffMembership : scopes
 User ||--o{ StaffMembership : holds
 Branch ||--o{ Order : receives
 Product ||--o{ Variant : sizes
 Order ||--|{ OrderItem : snapshots
 OrderItem ||--o{ ItemModifier : snapshots
 Order ||--|{ StatusEvent : records
 Order ||--o{ PaymentRecord : settles
 Order ||--o{ Receipt : freezes
 Receipt ||--o{ PrintAttempt : audits
 Order ||--o{ Outbox : schedules
 Order ||--|| IdempotencyRecord : deduplicates
```

First five relations are foundation (Django sessions logically reference users). Others planned. French and Arabic columns for two fixed languages. Normalize on expanding locales. Use DZD decimal strings, two places, no inferred tax. Single staff gate for read-only instance summary. Before writes require branch membership. Owner manages users and reports, manager manages branch catalog and exceptions, cashier accepts, prints and settles, kitchen sees preparation data only.

## Delivery sequence and gates

1. M1 home → filter or search → product detail. Staff → CSRF login → live summary → logout. Migrations, repeated seed, API contract, denied access, build, mobile RTL and desktop smoke.
2. M2 details → size and constrained modifiers → cart → guest quote → cash confirmation → secret tracking. Pickup free, named zone match or reject. Recheck availability, hours and authoritative prices under lock. Unique key plus body digest handles retries and mismatches. UUID and unique reference plus hashed expiring tracking secret. Atomically snapshot lines, fees, events and outbox. Test stale quotes and racing submissions.
3. M3 poll inbox every 4s → accept and print → prepare → ready for pickup or out for delivery → completed. Pending can be rejected or cancelled, accepted cancellation requires manager and reason. Terminal states immutable. Lock row, validate transition and audit actor. Cash due until explicit settlement. Test two competing accepts.
4. M4 optional storytelling, PWA and device QA after core flow. M5 staging, access review, encrypted restore drill, expand/contract migrations, previous compatible image rollback and client sign-off. No production release before printer, privacy, retention, performance and fiscal review.

## Print decision

[Browser dialog](https://developer.mozilla.org/en-US/docs/Web/API/Window/print) on deliberate staff action after idempotent acceptance persists ticket. Separate 58/80mm print CSS for minimal kitchen copy and itemized customer copy. Log attempted then unknown, failed or operator-confirmed. Popup failure preserves acceptance. Retry same snapshot and mark copy. Validate Windows driver, margins, cutter, Arabic shaping and paper on site. Future signed bridge behind PrintAdapter only after origin and device review.

## Compatibility

[Next installation](https://nextjs.org/docs/app/getting-started/installation) Node ≥20.9. Use 24, Next 16.4.2, React 19.3, TS 5.9 strict. [Django](https://www.djangoproject.com/download/) 6.1.4 patch target, [DRF](https://www.django-rest-framework.org/) 3.18 supports 6.1 and Python 3.14. [PostgreSQL](https://www.postgresql.org/support/versioning/) 17 supported, use updated minors. [Playwright](https://playwright.dev/docs/intro) Chromium. Prefer native Web Animations for a single movement. Defer [GSAP](https://gsap.com/community/standard-license/) and WebGL until choreography warrants them. Next, React, Tailwind and Zod use MIT, Django and DRF BSD, PostgreSQL its own permissive license. Review transitive notices and audit fresh installs in CI.
