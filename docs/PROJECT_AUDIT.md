# Project Audit

**Audit date:** 2026-12-08
**Scope:** Existing backend, frontend, database migrations, tests, container files, reverse proxies, and deployment documentation. Secret values in `.env` were intentionally not inspected.

## Requirements status

| Requirement | Status | Evidence | Remaining work |
|---|---|---|---|
| Admin dashboard and restaurant/menu management | Done | Dashboard, restaurant CRUD, database sequence, subscription controls, menu preview/history, update timestamps, replacement confirmation, and deactivate confirmation. | AWS-hosted flow still needs account-side deployment verification. |
| Cloud object storage and menu metadata | Partial | AWS S3 production adapter stores unique object keys and signs private reads; local Docker uses S3Mock through the same S3 API. PostgreSQL stores restaurant linkage, status, and upload times. | Verify actual AWS bucket/IAM and signed reads; the optional local filesystem adapter is not cloud storage. |
| Isolated public display | Done | `/display/:code`, public status messages, restaurant-code scoped queries/events, image preloading and fade. | Verify with two live displays in the deployed environment. |
| Automatic update and reconnect | Done | Browser `EventSource` consumes menu/subscription events; polling remains at 7 seconds; browser-managed SSE reconnect and visible offline state. | Test network interruption/recovery on an actual display device. |
| REST API | Done | Restaurant CRUD, menu upload/history/active menu, subscription status, validation, parameterized SQL, and centralized JSON errors. | Add browser-level/API integration tests against real PostgreSQL. |
| Docker packaging | Done | Multi-stage backend/frontend images, non-root runtime users, `.dockerignore`, health checks, and local S3Mock/PostgreSQL Compose services. | Build and run the production images on the target VM. |
| Cloud VM, Nginx, hosted database, HTTPS | Partial | Cloud Compose targets external PostgreSQL and S3; host Nginx template is SSE-friendly; VM setup and Certbot steps are documented. | Provision VM/RDS/DNS, configure security groups, issue TLS certificate, and capture deployment evidence. |
| Security controls | Partial | bcrypt, HttpOnly JWT cookie, login rate limit, Helmet, explicit CORS, parameterized SQL, file signature/size checks, private signed S3 reads, and production S3 enforcement are implemented. `.env` and `node_modules` are ignored. | Git metadata is absent here, so commit-history secret scanning cannot be verified; configure production secrets, IAM, CORS, and DB TLS. |
| Monitoring and health alarm | Partial | `/health` checks PostgreSQL and object storage; CloudWatch agent collects CPU/memory/disk/logs; alarm steps are in README. | Create IAM permissions, alarm/SNS resources, and verify metrics plus alert delivery. |
| Optional SSE and recovery notes | Done | Restaurant-isolated SSE, reconnect, fallback polling, RDS snapshot and S3 recovery instructions. | Perform a restore drill; do not claim recovery as tested until done. |

## Focused verification

- Backend tests: 49 Node tests and 9 Vitest API tests passed.
- Frontend production build passed; lint reports existing React hook/fast-refresh warnings.
- Isolated Docker demo: login, create ABC Restaurant as REST001, first upload, public display, replacement, automatic display image/timestamp change, and REST002 no-menu isolation passed using S3Mock.
- Both menu records were found in the object store; the database showed one active and one inactive menu and a last-update timestamp.
- Local and production Compose definitions parsed; the isolated stack's `/health` reported database and storage available.
- VM setup script passed `bash -n`; CloudWatch agent JSON parsed successfully.
- Real AWS S3, public-domain TLS, RDS, CloudWatch, and cross-device network behavior remain unverified without account resources.
- Git history could not be scanned because this workspace has no `.git` metadata; the source-only credential-pattern scan found no matches in `backend/src`.

## Risks and account-side checklist

1. Review the Git history in the actual clone with a secret scanner before pushing; this workspace has no Git metadata. Keep `.env` private, use a random 32-byte-or-longer `JWT_SECRET`, and remove `ADMIN_PASSWORD` after bootstrap.
2. Create private S3 and RDS resources, attach the VM IAM role, and restrict RDS ingress to the VM security group.
3. Allow only 22/80/443 at the cloud firewall and restrict SSH to the presenter’s IP; port 8080 is bound to loopback.
4. Configure DNS, host Nginx, HTTPS, `CORS_ORIGIN`, and `TRUST_PROXY_HOPS=1` for the single trusted host proxy.
5. Configure CloudWatch/SNS alarms and verify alert delivery, then perform and record an RDS/S3 recovery drill.

See the root [README](../README.md) and [manual demo checklist](MANUAL_TEST_CHECKLIST.md) for deployment and demonstration steps.