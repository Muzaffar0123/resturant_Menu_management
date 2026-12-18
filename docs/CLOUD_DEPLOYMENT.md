# Cloud Deployment

The production runbook is maintained in the root [README](../README.md#production-cloud-deployment-aws). It covers VM/firewall setup, private RDS, private S3 and IAM, Docker Compose, Nginx/SSE, Let's Encrypt, CloudWatch alarms, and backup recovery.

## Repository assets

- `deploy/docker-compose.yml` runs only the API and frontend; it expects an external PostgreSQL URL and requires S3 in production.
- `deploy/nginx.conf` is the host reverse-proxy template. The SSE route disables buffering and allows a one-hour read timeout.
- `deploy/setup.sh` installs Docker, Nginx, Certbot, UFW, and the CloudWatch agent on Ubuntu. Review it before running with `sudo`.
- `deploy/cloudwatch-agent.json` collects VM CPU, memory, disk, Nginx logs, and system logs.

## Account-side validation

The repository does not provision AWS resources. Before calling the deployment complete, create the VM, RDS instance, private S3 bucket, IAM roles, DNS, HTTPS certificate, SNS subscription, and CloudWatch alarms. Verify the app health endpoint and perform a backup restore drill. Never report cloud resources as deployed based only on local Compose tests.
