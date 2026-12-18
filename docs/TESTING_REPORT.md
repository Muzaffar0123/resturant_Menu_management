# Testing Report

## Current workspace checks (2026-12-08)

- Backend suite (`npm test`): 49 passed, 0 failed.
- API suite (`npm run test:api`): 9 passed, 0 failed.
- Focused storage suite (`node --test test/storageService.test.js`): 5 passed, 0 failed.
- Frontend production build: passed.
- Frontend lint: completed with existing React hook/export warnings; the two unused symbols found during audit were removed.
- Isolated Docker flow passed: admin login, ABC Restaurant -> REST001, first menu upload, full-screen display, second menu replacement, and automatic display update without reload.
- REST002 remained independent and showed its no-menu state. The database recorded one active and one inactive REST001 menu; both object keys were present in S3Mock.
- PostgreSQL/API/frontend/S3Mock containers reached healthy state; `/health` reported database and storage available.
- The current local `.env` has `MAX_UPLOAD_MB` outside the supported 1-5 range; startup was verified using the supported `MAX_UPLOAD_MB=5` override. Correct the local value for normal startup.

## Backend coverage

Authentication, JWT cookies, token revocation, rate limiting, CORS, restaurant CRUD, statistics, SSE isolation, public display payload, and database health behavior are covered by Node test cases.

## Not yet verified against live cloud services

- Real PostgreSQL migration/integration against a live server.
- Real AWS S3 upload and signed retrieval.
- EC2 public URL, Nginx TLS, firewall, and CloudWatch metrics.
- Git history secret scanning; this provided workspace has no `.git` metadata.

## Critical acceptance test procedure

1. Create REST001 and REST002.
2. Open `/display/REST001` and `/display/REST002` in separate browser windows.
3. Upload a menu to REST001.
4. Confirm REST001 changes automatically while REST002 remains unchanged.
5. Replace REST001's menu and confirm the old record remains in history.
6. Deactivate REST001's subscription and confirm its display changes to unavailable.

Mark this test passed only after browser evidence is recorded.
