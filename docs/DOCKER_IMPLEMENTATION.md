# Docker Implementation

## Container topology

```mermaid
flowchart LR
  Browser --> Frontend[Nginx static frontend on 127.0.0.1:8080]
  Frontend --> API[Express API]
  API --> Postgres[(PostgreSQL volume)]
  API --> Storage[S3Mock in local Docker / private AWS S3 in production]
```

## Services

- `postgres`: PostgreSQL 16 with persistent `postgres-data` volume and health check.
- `s3mock`: S3-compatible local test service with persistent `s3mock-data` volume and a readiness check.
- `api`: Express API with migration startup, non-root user, and the backend image health check.
- `frontend`: Vite production build served by unprivileged Nginx, bound to `127.0.0.1:8080`.
- The frontend Nginx proxies `/api` and `/health` to the API service; the cloud VM has a separate host Nginx reverse proxy.

## Persistence

- `postgres-data` stores database files.
- Local Docker sends menu objects through the S3 API to S3Mock; objects persist in `s3mock-data`.
- Production storage is private AWS S3 with signed read URLs; the production Compose file requires `STORAGE_PROVIDER=s3` and clears local S3 endpoints.

## Startup

```bash
POSTGRES_PASSWORD='<strong-local-password>' \
JWT_SECRET='<at-least-32-random-characters>' \
docker compose up --build -d
```

## Health

```bash
docker compose ps
curl http://localhost:8080/health
curl http://localhost:8080/health/database
```

Port `8080` is bound to loopback for local access and host-Nginx proxying. Production TLS terminates at the host Nginx configured in `deploy/nginx.conf`.
