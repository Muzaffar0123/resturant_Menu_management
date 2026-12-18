# Security Documentation

## Implemented controls

- bcrypt password hashing.
- JWT verification with expiration, issuer, audience, algorithm, and token-version checks.
- HttpOnly cookies and Secure cookie behavior in production.
- Login rate limiting.
- Protected administrator APIs.
- Helmet security headers and credentialed CORS allowlist.
- Parameterized PostgreSQL queries.
- Centralized JSON errors that hide database details.
- Multer memory storage, file signature and MIME checks, and a configurable 1-5 MB size limit (5 MB maximum).
- Public display payloads omit database object keys and administrator details.
- Root Docker Compose uses S3Mock for local integration; the optional local filesystem adapter is not used by that Compose stack.
- Production startup requires AWS S3, a private bucket, and short-lived signed read URLs.
- S3 buckets stay private and menu images are served with short-lived signed read URLs.

## Production requirements

- Keep `JWT_SECRET`, database passwords, and AWS credentials outside Git.
- Prefer an EC2 IAM role or secret manager over static AWS keys.
- Keep the S3 bucket private and serve images through signed URLs or a controlled proxy.
- Set `TRUST_PROXY_HOPS=1` only with one trusted Nginx proxy.
- Configure HTTPS and restrict CORS to the deployed frontend origin.
- Restrict PostgreSQL to private/container networking.
- Restrict VM firewall ports to SSH, HTTP, and HTTPS only.

## Known caveats

The login limiter is process-local and should use a shared store for horizontally scaled deployments. The optional local filesystem adapter is for direct development only; root Compose uses S3Mock through the S3 API. Cloud resources and TLS certificates must be configured and verified before production launch.
