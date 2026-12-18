# EC2 Deployment (Ubuntu 22.04)

Production runs the React frontend behind host Nginx on EC2. Docker publishes only `127.0.0.1:3000`; the API remains on the private Compose network. Menu objects use private AWS S3 and the EC2 IAM role.

## AWS Console Steps

1. Launch an Ubuntu Server 22.04 EC2 instance in your VPC. Create/attach a security group with inbound TCP 22 restricted to your IP and TCP 80/443 open. Do not open 3000 or 5432.
2. Allocate an Elastic IP and associate it with the instance.
3. Create an EC2 IAM role trusted by `ec2.amazonaws.com`. Attach a policy granting `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` on `arn:aws:s3:::YOUR_BUCKET/restaurants/*`, plus `s3:ListBucket` on `arn:aws:s3:::YOUR_BUCKET`. Attach the role to the EC2 instance. Do not create access keys for the application.
4. Create an RDS PostgreSQL database with public access disabled. Its security group must allow TCP 5432 from the EC2 security group only. Record the endpoint, DB name, username, and password.
5. Create a private S3 bucket in the selected region. Keep Block Public Access enabled and enable default encryption.
6. Create a DuckDNS subdomain and set its address to the EC2 Elastic IP. Wait for DNS to resolve before requesting HTTPS.

## EC2 Commands

1. Connect from your workstation:

   ```bash
   ssh -i /path/to/your-key.pem ubuntu@YOUR_ELASTIC_IP
   ```

2. Clone the project and run the idempotent host setup:

   ```bash
   git clone https://github.com/YOUR_GITHUB_USER/YOUR_REPOSITORY.git menu-cloud
   cd menu-cloud
   sudo ./deploy/setup.sh
   ```

   The script requires Ubuntu 22.04, installs Git, Docker/Compose, Nginx, Certbot, and UFW, resets UFW to allow inbound 22/80/443 only, and adds the login user to the Docker group. Log out and reconnect before running Docker without `sudo`.

3. Create the private environment file:

   ```bash
   cd ~/menu-cloud
   cp .env.example .env
   chmod 600 .env
   nano .env
   ```

   Fill the production variables below. Keep `.env` on the VM only. Set `COOKIE_SECURE=true` and `TRUST_PROXY_HOPS=1`. Leave AWS access-key variables unset so the SDK uses the EC2 IAM role.

4. Install the Nginx site and replace its placeholder with your DuckDNS name:

   ```bash
   sudo cp deploy/nginx.conf /etc/nginx/sites-available/menu-cloud
   sudo nano /etc/nginx/sites-available/menu-cloud
   sudo ln -sfn /etc/nginx/sites-available/menu-cloud /etc/nginx/sites-enabled/menu-cloud
   sudo rm -f /etc/nginx/sites-enabled/default
   sudo nginx -t
   sudo systemctl reload nginx
   ```

   Change `server_name your-domain.duckdns.org;` to your hostname. The HTTP server block is ready for Certbot to add TLS configuration.

5. Build the production images, apply migrations, and create the initial administrator:

   ```bash
   docker compose --env-file .env -f deploy/docker-compose.yml build
   docker compose --env-file .env -f deploy/docker-compose.yml run --rm api npm run migrate
   docker compose --env-file .env -f deploy/docker-compose.yml run --rm api npm run create-admin
   ```

   Remove `ADMIN_PASSWORD` from `.env` after the account is created.

6. Start the stack and test readiness through host Nginx:

   ```bash
   docker compose --env-file .env -f deploy/docker-compose.yml up -d
   docker compose --env-file .env -f deploy/docker-compose.yml ps
   curl -i http://127.0.0.1/health
   ```

7. After DuckDNS resolves and HTTP works, request HTTPS:

   ```bash
   sudo certbot --nginx -d YOUR_SUBDOMAIN.duckdns.org --redirect
   sudo certbot renew --dry-run
   ```

   Confirm `.env` has `CORS_ORIGIN=https://YOUR_SUBDOMAIN.duckdns.org` and `COOKIE_SECURE=true`, then recreate the API and verify HTTPS:

   ```bash
   docker compose --env-file .env -f deploy/docker-compose.yml up -d --force-recreate api
   curl -i https://YOUR_SUBDOMAIN.duckdns.org/health
   ```

8. For future releases, update from the repository root:

   ```bash
   bash deploy/update.sh
   ```

## `.env` Values

| Variable | Production value / action |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `5000` (container-internal; do not publish it) |
| `CORS_ORIGIN` | `https://YOUR_SUBDOMAIN.duckdns.org` |
| `TRUST_PROXY_HOPS` | `1` for the single host Nginx proxy |
| `COOKIE_SECURE` | `true` |
| `DATABASE_URL` | `postgresql://USER:PASSWORD@RDS_ENDPOINT:5432/DB_NAME` |
| `DATABASE_SSL` | `true` |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | `true` |
| `DATABASE_POOL_MAX` | `10` or sized for RDS |
| `DATABASE_IDLE_TIMEOUT_MS` | `30000` |
| `DATABASE_CONNECTION_TIMEOUT_MS` | `5000` |
| `JWT_SECRET` | Generate on the VM with `openssl rand -base64 48`; at least 32 bytes |
| `JWT_EXPIRES_IN` | `8h` or your chosen session lifetime |
| `STORAGE_PROVIDER` | `s3` |
| `AWS_REGION` | Your S3 bucket region |
| `AWS_S3_BUCKET` | Your private bucket name |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT` | Leave empty for AWS S3 |
| `MENU_SIGNED_URL_TTL_SECONDS` | `900` (allowed range 60–3600) |
| `MAX_UPLOAD_MB` | Integer from `1` to `5` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Temporary bootstrap credentials; password is 12–72 UTF-8 bytes; remove after bootstrap |
| `ADMIN_NAME` / `ADMIN_PHONE` | Optional administrator profile values |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | Local Compose database only; not used by production Compose |
| `S3MOCK_*` / `S3MOCK_API_PORT` / `S3MOCK_CONSOLE_PORT` / `FRONTEND_PORT` | Local Compose only; not used in production |
| `MENU_LOCAL_STORAGE_DIR` | Leave empty; production uses S3 |

Do not add `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY`. The AWS SDK credential chain uses the EC2 role when they are absent.

## Troubleshooting

| Symptom | Checks and fix |
|---|---|
| `502 Bad Gateway` | Check `docker compose ... ps`, API health/logs, and that Nginx proxies to `127.0.0.1:3000`. |
| S3 `AccessDenied` | Confirm the EC2 role is attached, bucket/region match `.env`, and its policy grants object actions plus `s3:ListBucket`. Keep the bucket private. |
| Database connection refused | Check RDS status/endpoint, `DATABASE_URL`, TLS settings, subnet routing, and RDS ingress from the EC2 security group on 5432. |
| SSE not updating | Check `/api/display/CODE/stream`, Nginx buffering/cache settings, empty `Connection` header, one-hour read timeout, and browser reconnect state. Polling remains the fallback. |
| Port 80 not reachable | Check the EC2 security group, `sudo ufw status`, Nginx service/config, DuckDNS A record, and Elastic IP association. |