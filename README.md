# Menu Cloud — Multi-Restaurant Digital Menu System

Menu Cloud is a full-stack application for managing digital menus across multiple restaurants and showing the active menu on public, full-screen displays. It provides an administrator workspace for restaurant and subscription management, live menu previews, menu uploads, and real-time display updates.

> Project status: the application includes cookie-based admin authentication, sequence-generated restaurant codes, menu management, private S3 storage with signed reads, isolated SSE plus polling fallback, Docker packaging, and cloud deployment templates. AWS resources, domain/TLS, RDS, and CloudWatch still require account setup and live verification; see [`docs/PROJECT_AUDIT.md`](docs/PROJECT_AUDIT.md).

## Table of contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Implemented routes and API](#implemented-routes-and-api)
- [Environment configuration](#environment-configuration)
- [Local development](#local-development)
- [Testing](#testing)
- [Frontend routes](#frontend-routes)
- [Deployment readiness](#deployment-readiness)
- [Security guidelines](#security-guidelines)
- [Project conventions](#project-conventions)
- [Audit and roadmap](#audit-and-roadmap)

## Features

### Administrator workspace

- Responsive dashboard for restaurant totals and subscription status
- Restaurant list with name/code search and subscription filtering
- Create, edit, and delete restaurant workflows
- Active/inactive subscription controls
- Restaurant detail and live preview page
- Menu image selection with JPG, PNG, and WebP validation
- 5 MB upload limit, local image preview, upload progress, and replace confirmation
- Subscription deactivation confirmation and transient success notifications
- Public display URL copying
- Login state and protected frontend route handling
- Responsive sidebar navigation and logout workflow

### Public display

- Full-screen, black-background menu presentation
- Images rendered with `object-contain`
- Loading, not-found, no-menu, inactive, and error states
- Live SSE updates for menu and subscription changes
- Polling fallback every `VITE_POLL_INTERVAL` seconds (default 7)
- Browser-managed SSE reconnect with a visible offline/reconnecting indicator
- Polling fallback every 7 seconds when SSE is unavailable
- Automatic cursor hiding after inactivity
- Optional live/polling connection indicator shown with the `D` key

### Real-time backend service

- Restaurant-code-isolated SSE client channels
- Initial `connected` event
- 25-second heartbeat comments
- `menu_updated` notifications
- `subscription_changed` notifications
- Automatic client cleanup on disconnect or write failure

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Axios, Tailwind CSS 4, Lucide React |
| Backend | Node.js ES modules, Express 5 |
| Security | Helmet, CORS, cookie-parser, JWT and bcrypt dependencies, express-rate-limit |
| Database | PostgreSQL through `pg`, migration-managed schema, and sequence-generated restaurant codes |
| File handling | Multer, magic-byte validation, AWS S3 private storage with signed read URLs, and S3Mock for local Docker integration |
| Real-time updates | Server-Sent Events |
| Reverse proxy | Container Nginx and host Nginx templates; SSE buffering is disabled |
| Testing | Node.js built-in test runner |
| Deployment | Dockerfiles, Docker Compose, and Nginx reverse proxy are implemented |

## Architecture

```mermaid
flowchart LR
  Admin[Admin browser] --> TLS[Nginx on cloud VM]
  Display[Restaurant display] --> TLS
  TLS --> Web[React static app]
  TLS --> API[Express API and SSE]
  Web --> API
  API --> DB[(Private PostgreSQL / RDS)]
  API --> Bucket[(Private S3 bucket)]
  VM[Cloud VM] --> CW[CloudWatch agent]
  TLS --> VM
```

The backend uses ES modules and follows the intended structure:

```text
backend/src/
├── app.js           # Express middleware, health route, and route mounting
├── config/db.js     # PostgreSQL pool and health-check helper
├── controllers/     # Auth and restaurant request handlers
├── middleware/      # JWT auth and centralized API errors
├── routes/          # Auth, restaurant, stats, and display routers
├── services/        # Restaurant SQL service and SSE logic
```

## Project structure

```text
.
├── README.md
├── .env.example
├── package.json
├── docker-compose.yml       # Local postgres, API, and frontend/Nginx services
├── backend/
│   ├── package.json
│   ├── src/
│   │   ├── app.js
│   │   ├── config/db.js
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── services/
│   ├── test/
│   ├── scripts/             # Migration and administrator bootstrap commands
│   └── sql/
│       ├── schema.sql
│       └── migrations/      # Versioned PostgreSQL schema
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── context/AuthContext.jsx
│   │   ├── components/
│   │   └── pages/
│   ├── public/
│   ├── dist/                # Generated frontend build output
│   ├── index.html
│   └── vite.config.js
├── nginx/default.conf
├── deploy/                 # Cloud Compose, host Nginx, VM setup, CloudWatch agent
└── docs/MANUAL_TEST_CHECKLIST.md
```

## Implemented routes and API

### Backend

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Readiness check for PostgreSQL and configured object storage; returns 503 if either fails |
| `GET` | `/health/database` | PostgreSQL readiness check; returns HTTP 503 when unavailable |
| `POST` | `/api/auth/login` | Checks administrator credentials and sets an HttpOnly JWT cookie |
| `POST` | `/api/auth/logout` | Clears the administrator cookie |
| `GET` | `/api/auth/me` | Returns the current authenticated administrator |
| `GET` | `/api/restaurants` | Lists restaurants with active-menu metadata |
| `GET` | `/api/restaurants/:code` | Retrieves one restaurant and its active-menu metadata |
| `POST` | `/api/restaurants` | Creates a restaurant; the database generates the code |
| `PATCH` | `/api/restaurants/:code` | Updates restaurant name, description, and/or subscription status |
| `PATCH` | `/api/restaurants/:code/subscription` | Updates subscription status (compatibility endpoint for the UI) |
| `DELETE` | `/api/restaurants/:code` | Deletes a restaurant and cascades its menu records |
| `GET` | `/api/stats` | Returns restaurant counts, menu counts, and recent menu updates |
| `GET` | `/api/display/:code/stream` | Opens an SSE stream for a valid restaurant code |

A restaurant code must match `REST` followed by at least three digits, such as `REST001` or `REST991`. A PostgreSQL sequence assigns codes atomically, so concurrent creates do not rely on row counts. Invalid codes return HTTP 400 with:

```json
{ "error": "Invalid restaurant code." }
```

Example SSE connection:

```text
GET /api/display/REST001/stream
Accept: text/event-stream
```

The stream sends:

```text
event: connected
data: {}

: heartbeat

```

### API conventions and access

Restaurant, stats, and `/api/auth/me` endpoints require a valid session. Login sets an `admin_token` HttpOnly cookie; requests may also use a bearer token. The signed JWT is never returned in JSON. Logout clears the cookie and increments the administrator's database token version, revoking all previously issued JWTs for that administrator. The public display stream and process/database health endpoints are public.

Login validates the email and password, uses bcrypt for password comparison, returns the generic `Invalid credentials.` response for unknown users and wrong passwords, and is limited to 10 attempts per 15 minutes. JWT verification checks the signing algorithm, issuer, audience, expiration, current administrator record, and current token version. There is no public administrator registration endpoint.

Create request example:

```json
{ "name": "The Garden Kitchen", "description": "Fresh local food" }
```

Dashboard response shape:

```json
{
  "total": 3,
  "active": 2,
  "inactive": 1,
  "withMenus": 2,
  "recentMenuUpdates": []
}
```

API errors use JSON, for example `{ "error": "Restaurant not found." }`. Duplicate database constraints return HTTP 409; invalid input returns HTTP 400; unknown records return HTTP 404.

The UI includes menu preview, history, first upload, replacement, and public display surfaces. Uploads use Multer memory storage, content signature validation, unique object keys, and the selected StorageService. Local disk is supported only for development; production startup requires S3.

## Environment configuration

Copy the root example file into the backend directory and set local values:

```bash
cp .env.example backend/.env
```

The current application reads:

| Variable | Purpose |
|---|---|
| `PORT` | Backend listening port (defaults to `5000`) |
| `CORS_ORIGIN` | Allowed browser origin (defaults to `http://localhost:5173`) |
| `DATABASE_URL` | PostgreSQL connection string; required for migrations and startup |
| `DATABASE_SSL` | Optional SSL override; defaults to enabled in production |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Defaults to `true`; do not disable certificate checks in production |
| `DATABASE_POOL_MAX` | Maximum PostgreSQL pool size (defaults to `10`) |
| `DATABASE_IDLE_TIMEOUT_MS` | Pool idle timeout |
| `DATABASE_CONNECTION_TIMEOUT_MS` | PostgreSQL connection timeout |
| `JWT_SECRET` | Required signing secret for administrator sessions |
| `JWT_EXPIRES_IN` | JWT lifetime (defaults to `8h`) |
| `COOKIE_SECURE` | Controls the cookie `Secure` flag; set `true` in production |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Temporary bootstrap values for `npm run create-admin` |
| `TRUST_PROXY_HOPS` | Number of trusted reverse proxies; keep `0` unless the backend is behind known proxies |
| `NODE_ENV` | Set to `production` to require S3, enable database SSL by default, and use Secure cookies |
| `STORAGE_PROVIDER` | `s3` for Docker and production; `local` is an optional direct-development adapter |
| `AWS_REGION` / `AWS_S3_BUCKET` | Local Docker defaults target S3Mock; set your AWS region/private bucket for deployment and use the VM IAM role |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT` | Local S3-compatible endpoint values; clear both for AWS S3 deployments |
| `S3MOCK_ACCESS_KEY` / `S3MOCK_SECRET_KEY` | Local-only credentials used by the Docker S3Mock integration |
| `MENU_SIGNED_URL_TTL_SECONDS` | Private menu image URL lifetime, 60-3600 seconds (default 900) |
| `MAX_UPLOAD_MB` | Image upload limit from 1 to 5 MB (default 5) |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Keep `true` for verified database TLS certificates |

Generate a signing secret and do not commit real credentials:

```dotenv
JWT_SECRET=<generate-a-long-random-value>
```

In production, prefer a cloud secret manager or workload identity instead of checking credentials into `.env` files.

## Local development

### Prerequisites

- Node.js 20 or newer is recommended
- npm
- PostgreSQL 15 or newer
- Docker and Docker Compose for the local container stack

### 1. Install dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure and initialize PostgreSQL

```bash
cd backend
cp ../.env.example .env
nano .env
npm run migrate
npm run create-admin
```

Set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 bytes, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` in `backend/.env` before running these commands. Migration `006` aligns the canonical admin, restaurant, menu, and marker fields; migration `007` keeps canonical and legacy menu fields synchronized. Migrations run automatically in the backend Docker container. The admin bootstrap accepts passwords from 12 to 72 UTF-8 bytes and hashes them with bcrypt cost 12. Remove `ADMIN_PASSWORD` from the environment file after creating the account.

### 3. Start the backend

```bash
cd backend
npm run dev
```

The backend listens at `http://localhost:5000` by default.

### 4. Start the frontend

Open a second terminal:

```bash
cd frontend
npm run dev
```

Vite normally serves the application at `http://localhost:5173` and proxies `/api` and `/health` requests to the backend on port 5000.

### 5. Verify the backend

```bash
curl http://localhost:5000/health
curl http://localhost:5000/health/database
curl -N http://localhost:5000/api/display/REST001/stream
```

## Testing

### Backend tests

```bash
cd backend
npm test
```

The current suite covers:

- PostgreSQL pool configuration and SSL defaults
- Database health query behavior
- Protected restaurant API access
- Sequence-based restaurant code SQL and create response
- Duplicate/invalid input responses
- Restaurant list/detail/update/delete behavior
- Database-backed dashboard statistics
- Admin login, HttpOnly cookie, and session retrieval
- Authentication checks documented in [`docs/AUTHENTICATION_TESTING.md`](docs/AUTHENTICATION_TESTING.md)
- SSE response headers, initial connection event, and notifications

Backend API tests use an injected query stub and do not require a live PostgreSQL server. The migration and queries should also be exercised against a dedicated PostgreSQL database before deployment.

### Frontend checks

```bash
cd frontend
npm run lint
npm run build
```

The automated API suite uses injected database fakes; run migrations and the manual checklist against a dedicated PostgreSQL instance before deployment. Cloud-provider permissions and live signed URL behavior must be verified in your AWS account.

## Frontend routes

| Route | Access | Purpose |
|---|---|---|
| `/login` | Public | Administrator login |
| `/dashboard` | Protected | Statistics and recent menu activity |
| `/restaurants` | Protected | Restaurant search, filtering, creation, editing, subscription changes, and deletion |
| `/restaurants/:code` | Protected | Detail view, menu preview, upload, and history |
| `/display/:code` | Public | Full-screen digital menu display |

The public display intentionally bypasses the administrator authentication redirect.

## Deployment readiness

See [DEPLOYMENT.md](DEPLOYMENT.md) for the production EC2/Ubuntu 22.04, RDS, S3, Nginx, DuckDNS, and Certbot runbook.

### Local Docker

The root `docker-compose.yml` runs PostgreSQL, the API, frontend, and a persistent S3Mock object-store service. The API uses the S3 interface in Docker; menu image bytes are stored in the `s3mock-data` volume, not in the API container's upload directory. The frontend is bound to `127.0.0.1:8080`, and the local S3 endpoint is available on `127.0.0.1:9090`. Copy `.env.example` to `.env`, set matching PostgreSQL credentials, a random `JWT_SECRET` of at least 32 bytes, `ADMIN_EMAIL`, and a temporary strong `ADMIN_PASSWORD`, then run:

```bash
docker compose up --build -d
docker compose ps
docker compose exec api npm run create-admin
curl http://localhost:8080/health
```

The API container applies migrations during startup. The health endpoint reports database and object-store readiness. Use the dashboard to create the first restaurant. The optional `npm run seed-demo` inserts ABC Restaurant as `REST001`, so do not run it before rehearsing the create-from-UI scenario.

### Production Cloud Deployment (AWS)

Production uses a cloud VM for Docker/Nginx, private RDS PostgreSQL, and a private S3 bucket. `deploy/docker-compose.yml` intentionally does not start local PostgreSQL and pins the API to S3; application startup rejects local storage in production.

1. Create an Ubuntu 22.04/24.04 VM with a static public IP and DNS A record. Configure its security group to allow only inbound TCP 22, 80, and 443; restrict SSH (22) to your own IP. Do not expose port 8080 or PostgreSQL.
2. Create a private RDS PostgreSQL database. Allow port 5432 only from the VM security group, enable automated backups, and use the RDS CA/TLS settings. Set `DATABASE_URL` to the RDS endpoint and `DATABASE_SSL=true`.
3. Create a private S3 bucket with Block Public Access, bucket-owner-enforced ownership, and default encryption. Enable versioning if recovery of deleted/replaced menu files is required.
4. Attach an EC2 IAM role before setup. Grant the application only `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` for `arn:aws:s3:::YOUR_BUCKET/restaurants/*`, plus `s3:ListBucket` for the bucket (used by the storage health probe). Grant CloudWatch agent publishing permissions, such as `CloudWatchAgentServerPolicy`. Do not add static AWS keys to `.env` on the VM.
5. SSH to the VM, clone the repository, and run `sudo ./deploy/setup.sh`. It installs Docker, Nginx, Certbot, UFW, and the CloudWatch agent. UFW allows 22/80/443; keep the cloud security group equally restrictive.
6. Copy `.env.example` to the repository root as `.env`. Set `NODE_ENV=production`, `DATABASE_URL` for RDS, `DATABASE_SSL=true`, `CORS_ORIGIN=https://YOUR_DOMAIN`, `TRUST_PROXY_HOPS=1`, `JWT_SECRET` (for example, generate with `openssl rand -base64 48`), `ADMIN_EMAIL`, temporary `ADMIN_PASSWORD`, `AWS_REGION`, `AWS_S3_BUCKET`, and `STORAGE_PROVIDER=s3`. Clear `S3_ENDPOINT` and `S3_PUBLIC_ENDPOINT` so the AWS SDK uses its standard endpoint and the VM IAM role. Keep `.env` private and never commit it.
7. Build and initialize the cloud deployment:

  ```bash
  docker compose --env-file .env -f deploy/docker-compose.yml build
  docker compose --env-file .env -f deploy/docker-compose.yml run --rm api npm run migrate
  docker compose --env-file .env -f deploy/docker-compose.yml run --rm api npm run create-admin
  ```

  Remove `ADMIN_PASSWORD` from `.env` after account creation. The service requires that value only for the one-time bootstrap command.
8. Replace `menu.example.com` in `deploy/nginx.conf` with your domain, install it as `/etc/nginx/sites-available/menu-cloud`, enable the site, disable the default site, run `sudo nginx -t`, and reload Nginx. The template disables buffering for `/api/display/`, sets a one-hour read timeout, and proxies to the loopback-only Compose port.
9. Start the application and verify health:

  ```bash
  docker compose --env-file .env -f deploy/docker-compose.yml up -d
  docker compose --env-file .env -f deploy/docker-compose.yml ps
  curl -i https://YOUR_DOMAIN/health
  ```

10. After DNS resolves and HTTP works, run `sudo certbot --nginx -d YOUR_DOMAIN` to obtain and renew a Let's Encrypt certificate. Confirm HTTPS redirect and secure cookies. Keep `CORS_ORIGIN` set to the HTTPS origin and recreate the API after changing `.env`.
11. Verify CloudWatch agent metrics/logs in `MenuCloud/VM` and `/menu-cloud/*`. Create an SNS topic and subscription, then create an EC2 status-check alarm (replace IDs/ARNs):

  ```bash
  aws cloudwatch put-metric-alarm --alarm-name menu-cloud-vm-status \
    --namespace AWS/EC2 --metric-name StatusCheckFailed --statistic Maximum \
    --period 60 --evaluation-periods 2 --threshold 1 \
    --comparison-operator GreaterThanOrEqualToThreshold \
    --dimensions Name=InstanceId,Value=YOUR_INSTANCE_ID \
    --alarm-actions YOUR_SNS_TOPIC_ARN
  ```

  Add a second alarm for `MenuCloud/VM` metric `mem_used_percent` (for example, threshold 85%) and verify alarm delivery. The included agent config collects CPU, memory, root-disk usage, Nginx logs, and syslog.
12. Run [`docs/MANUAL_TEST_CHECKLIST.md`](docs/MANUAL_TEST_CHECKLIST.md) from another device and capture actual VM, RDS, S3, Docker, and CloudWatch evidence for the course demonstration.

### Backup and Recovery

- Enable RDS automated backups (7-14 day retention) and create a manual snapshot before migrations or releases.
- Enable S3 versioning and lifecycle rules appropriate for the bucket; avoid lifecycle expiration of current menu images.
- To recover, restore the RDS snapshot to a new instance, restore needed S3 object versions, update `DATABASE_URL`, validate `/health`, and confirm active menu rows resolve to images before switching traffic.
- Perform a restore drill in a separate database/bucket. A configured backup is not verified until restore succeeds.

## Security guidelines

- Keep JWT secrets, database credentials, and storage credentials out of source control
- Use HttpOnly, `SameSite=Lax`, and production `Secure` authentication cookies
- Set an appropriate authentication cookie lifetime, such as eight hours
- Use at least 32 random bytes for `JWT_SECRET`; JWTs are algorithm-, issuer-, audience-, expiry-, and database-token-version-verified
- Logout increments the admin token version, invalidating prior sessions; protect the database and JWT secret accordingly
- Set `TRUST_PROXY_HOPS` only for known reverse proxies so client-IP login limits use the correct address
- Apply login rate limiting, for example 10 attempts per 15 minutes
- Validate and restrict uploaded files by MIME type and size
- Use parameterized SQL queries exclusively; never concatenate dynamic SQL
- Generate restaurant codes through a PostgreSQL sequence
- Use unique object keys for every menu upload
- Apply Helmet and explicit Nginx security headers
- Use generic login errors such as `Invalid credentials`
- Add centralized 400/401/403/404/500 JSON error handling
- Configure CORS for the deployed frontend origin only

## Project conventions

- Backend uses Node.js ES modules and `async`/`await`
- Backend code should be organized under `src/config`, `src/middleware`, `src/routes`, `src/controllers`, and `src/services`
- API responses should use JSON and explicit HTTP status codes
- Dynamic database values must use PostgreSQL parameter arrays
- Restaurant codes use the format `REST001`, `REST002`, and so on
- Frontend components should be functional React components using hooks
- Frontend styling should use responsive Tailwind utility classes
- Menu objects and API payloads may use both camelCase and snake_case while compatibility boundaries are settled
- Keep secrets in environment variables or managed secret services

## Local Demo URL

After configuring root `.env`, start the local Compose stack with `docker compose up --build -d`. The UI is at `http://localhost:8080/login`; health is at `http://localhost:8080/health`. Run `docker compose exec api npm run create-admin` once, then sign in and follow [`docs/MANUAL_TEST_CHECKLIST.md`](docs/MANUAL_TEST_CHECKLIST.md). The optional `docker compose exec api npm run seed-demo` seeds ABC Restaurant at `REST001`; use it only when you want preloaded data, not before testing auto-generated first IDs. Stop with `docker compose down`; this preserves the local PostgreSQL volume.

### Production S3 storage (AWS)

Set `STORAGE_PROVIDER=s3`, `AWS_REGION`, and `AWS_S3_BUCKET` in the backend environment. Use a private bucket and VM IAM role in AWS. Do not commit AWS credentials or place secret keys in source control.

```bash
export AWS_REGION=us-east-1
export AWS_S3_BUCKET=menu-cloud-private-prod

if [[ "$AWS_REGION" == "us-east-1" ]]; then
  aws s3api create-bucket --bucket "$AWS_S3_BUCKET" --region us-east-1
else
  aws s3api create-bucket --bucket "$AWS_S3_BUCKET" --region "$AWS_REGION" \
    --create-bucket-configuration LocationConstraint="$AWS_REGION"
fi

aws s3api put-public-access-block --bucket "$AWS_S3_BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

aws s3api put-bucket-ownership-controls --bucket "$AWS_S3_BUCKET" --ownership-controls \
  'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'

aws s3api put-bucket-encryption --bucket "$AWS_S3_BUCKET" --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
```

Attach this minimal IAM policy to the EC2 instance role or workload identity:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "MenuObjectAccess",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::menu-cloud-private-prod/restaurants/*"
    },
    {
      "Sid": "MenuBucketLocation",
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::menu-cloud-private-prod"
    }
  ]
}
```

Production backend environment:

```dotenv
STORAGE_PROVIDER=s3
AWS_REGION=us-east-1
AWS_S3_BUCKET=menu-cloud-private-prod
MENU_SIGNED_URL_TTL_SECONDS=900
# Do not set static AWS access keys on EC2; use the attached instance role.
```

For local development only, use a short-lived AWS profile/credential chain outside the committed environment file. Production must use the VM IAM role.

```dotenv
AWS_ACCESS_KEY_ID=<local-access-key>
AWS_SECRET_ACCESS_KEY=<local-secret-key>
AWS_SESSION_TOKEN=<optional-session-token>
```

After uploading through the app:

```bash
aws s3api list-objects-v2 --bucket "$AWS_S3_BUCKET" --prefix 'restaurants/REST001/menus/'
aws s3api head-object --bucket "$AWS_S3_BUCKET" --key '<object-key-from-the-upload-response>'
```

Presigned read URLs expire after `MENU_SIGNED_URL_TTL_SECONDS` and public bucket access remains blocked.

## Audit and Remaining Work

[`docs/PROJECT_AUDIT.md`](docs/PROJECT_AUDIT.md) records code-level verification and items that cannot be completed without your cloud account. Before submission, provision RDS/S3/VM resources, apply the least-privilege IAM role, obtain HTTPS, create SNS-backed CloudWatch alarms, perform a backup restore drill, and capture live deployment evidence. These are account-side actions, not claims made by the repository.
