# API v1

[OpenAPI 3.1](../packages/api-contract/openapi.json) includes the original resources and the [ordering and operations API](backend.md). Browser requests use the Next same-origin rewrite. Server-rendered public reads go directly to API_ORIGIN. Cash orders and customer profiles are supported. Online payments remain disabled.

- GET /api/v1/catalog returns categories in display order with bilingual products, including unavailable rows. DZD prices are decimal strings. Only trusted local WebP paths are rendered. Treat the response as presentation data. Quote and revalidate server-side in M2.
- GET /api/v1/health runs SELECT 1. Use HTTP success as readiness.
- GET /api/v1/session sets the HttpOnly CSRF cookie and returns a masked csrf value. Send this in X-CSRFToken with cookies for POST login and DELETE logout. Refresh after login because the secret rotates. JSON or form fields username and password. Never log requests or tokens.
- GET /api/v1/admin/summary requires an active staff session. Counts include the entire instance, with a separate available count.

Login returns 400 invalid_input for invalid fields, 403 denied for credentials, 429 on throttling. Middleware CSRF errors may be HTML. UI treats these as generic failures. Default-deny DRF permissions apply to future views. The demo throttle uses process memory and the immediate peer address, so proxied requests share a bucket. Before staging, configure a trusted proxy boundary, distributed limits and consistent localized error codes. The local demo uses an ignored persistent signing key.
