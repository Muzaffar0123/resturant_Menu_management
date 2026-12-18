# Docker Setup

## Services

- `postgres`: PostgreSQL 16 with persistent volume and health check.
- `s3mock`: local S3-compatible service with a persistent object volume.
- `api`: Express API with migration startup command and health check.
- `frontend`: Vite production build served through unprivileged Nginx on `127.0.0.1:8080`.
- The frontend Nginx proxies API and health requests; cloud deployments add host Nginx for public HTTP/HTTPS.

## Local configuration

```bash
cp .env.example .env
```

Set at least `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.

## Start

```bash
POSTGRES_PASSWORD='<strong-value>' JWT_SECRET='<32+-byte-secret>' docker compose up --build -d
```

Run an administrator seed inside the backend container after migration:

```bash
docker compose exec api npm run create-admin
```

## Verify

```bash
docker compose ps
docker compose logs --tail=100 api
docker compose exec postgres pg_isready -U menu_cloud -d menu_cloud
curl http://localhost:8080/health
```

PostgreSQL data persists in `postgres-data`; Docker menu objects persist in `s3mock-data` and use the S3 API. Production uses a private AWS S3 bucket and VM IAM role.
