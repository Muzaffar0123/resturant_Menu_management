# Cloud Monitoring

The CloudWatch agent template is [`deploy/cloudwatch-agent.json`](../deploy/cloudwatch-agent.json). It publishes CPU, memory, and root-disk usage to the `MenuCloud/VM` namespace and collects Nginx and system logs. The Ubuntu setup script installs and starts the agent; the VM must have an attached IAM role with CloudWatch agent permissions before the agent can publish.

## Health alarm

The root [README cloud runbook](../README.md#production-cloud-deployment-aws) includes an EC2 `StatusCheckFailed` alarm command. Create an SNS topic and subscription first, then attach the topic ARN as the alarm action. Add alarms for the `MenuCloud/VM` `mem_used_percent` metric and disk usage. Configure CPU and VM status alarms from the standard `AWS/EC2` metrics.

The application `/health` endpoint checks both PostgreSQL and the configured storage provider and returns HTTP 503 if either is unavailable. Verify it through the public HTTPS Nginx endpoint during deployment. CloudWatch resources and alarm delivery are account-side configuration and remain unverified until metric data and a test notification are observed.

## Evidence checklist

- EC2 instance/system status and CPU metrics.
- CloudWatch agent memory and disk metrics.
- Nginx/system log streams.
- Alarm state and delivered SNS notification.
- Successful HTTPS `/health` response with database and storage available.
