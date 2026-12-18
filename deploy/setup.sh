#!/usr/bin/env bash
set -euo pipefail

if [[ "$EUID" -ne 0 ]]; then
  printf 'Run this script with sudo: sudo ./deploy/setup.sh\n' >&2
  exit 1
fi

if [[ ! -f /etc/os-release ]]; then
  printf 'This setup script requires Ubuntu Linux.\n' >&2
  exit 1
fi

. /etc/os-release
if [[ "$ID" != "ubuntu" || "$VERSION_ID" != "22.04" ]]; then
  printf 'This setup script requires Ubuntu 22.04 (detected %s %s).\n' "$ID" "$VERSION_ID" >&2
  exit 1
fi

target_user="${SUDO_USER:-}"
if [[ -z "$target_user" || "$target_user" == "root" ]]; then
  printf 'Run with sudo from the login user, for example: sudo ./deploy/setup.sh\n' >&2
  exit 1
fi

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
architecture="$(dpkg --print-architecture)"
case "$architecture" in
  amd64|arm64) ;;
  *) printf 'Unsupported Ubuntu architecture: %s\n' "$architecture" >&2; exit 1 ;;
esac

apt-get update
apt-get install -y ca-certificates curl git gnupg nginx certbot python3-certbot-nginx ufw
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu %s stable\n' \
  "$architecture" "$VERSION_CODENAME" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker nginx

# This targets a new EC2 VM and resets UFW to the requested inbound allowlist.
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

agent_package="/tmp/amazon-cloudwatch-agent.deb"
curl -fsSL "https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/${architecture}/latest/amazon-cloudwatch-agent.deb" \
  -o "$agent_package"
dpkg -i "$agent_package"
install -m 0644 "$script_dir/cloudwatch-agent.json" \
  /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json

if [[ -x /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl ]]; then
  /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
    -a fetch-config -m ec2 \
    -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json -s
fi

usermod -aG docker "$target_user"

printf '\nVM setup complete. Log out and back in for Docker group membership. Configure the AWS security group, IAM role, RDS, S3, Nginx site, TLS, and .env before serving traffic.\n'