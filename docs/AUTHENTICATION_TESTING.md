# Administrator Authentication Test Plan

**Last verified:** 2026-12-08
**Automated command:** `cd backend && npm test`
**Latest full-suite result:** 49 passed, 0 failed.

Tests run against an injected PostgreSQL query double, not a live PostgreSQL instance. The successful-login and session tests use bcrypt-generated test credentials. No production credentials are used.

| # | Test case | Expected result | Actual result |
|---|---|---|---|
| 1 | Login with valid email/password | HTTP 200, administrator identity only, HttpOnly cookie with `SameSite=Lax`, path `/`, and expiry | PASS |
| 2 | Login with incorrect password | HTTP 401 with generic `Invalid credentials.`; no token returned | PASS |
| 3 | Login with an unknown email | Same HTTP 401 body as a wrong password | PASS |
| 4 | Login with malformed email or password | HTTP 400; database is not queried | PASS |
| 5 | Access dashboard without authentication | HTTP 401; no dashboard data is returned | PASS |
| 6 | Access dashboard with a valid token | HTTP 200 and database-backed stats | PASS |
| 7 | Access dashboard with an expired token | HTTP 401 | PASS |
| 8 | Logout with an active session | HTTP 200, cookie cleared, server-side token version incremented | PASS |
| 9 | Reuse the token after logout | HTTP 401 on a protected endpoint | PASS |
| 10 | Logout with an expired cookie | HTTP 200 and cookie cleared | PASS |
| 11 | Exceed login rate limit | First 10 requests remain eligible; request 11 returns HTTP 429 JSON | PASS |
| 12 | Restore session after page refresh | Existing HttpOnly cookie sent to `GET /api/auth/me`; returns identity without password hash | PASS via API session test; not run in a real browser |
| 13 | Open public display without admin login | SSE stream returns HTTP 200 and `connected` event | PASS |
| 14 | Credentialed CORS from configured UI origin | CORS response allows configured origin and credentials | PASS |
| 15 | Production cookie configuration | Login cookie includes the `Secure` attribute | PASS |

## Security checks

- The frontend stores no JWT in `localStorage` or `sessionStorage`; Axios uses `withCredentials`.
- The server only returns administrator `id` and `email`, never the password hash or JWT.
- Passwords are compared with `bcryptjs`; the private admin bootstrap hashes passwords with cost factor 12.
- Login uses a dummy bcrypt hash for unknown users so account existence is not directly distinguishable by response timing.
- JWT verification pins `HS256`, issuer, audience, and expiration.
- JWTs include a per-admin token version checked against the existing `admins` row. Logout increments this value, invalidating all issued tokens for that administrator.
- No public administrator registration route exists.
- Auth middleware is scoped to administrator/authenticated API routers. Public display and SSE routes remain outside it.
- The login rate limiter uses the Express process memory store. Multi-instance production deployments should use a shared rate-limit store.
- Configure `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies (for example `1` behind one private Nginx proxy); leave it at `0` when the backend is directly exposed.

## PostgreSQL integration gap

`DATABASE_URL` was not configured for this run, so migrations, actual bcrypt credential lookup, token-version persistence, and concurrent/revocation behavior have not been verified against a live database. Apply migrations `001` and `002`, then rerun the auth flows against a dedicated test database before production rollout.
