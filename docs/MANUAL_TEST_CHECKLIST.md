# Manual Demo and Deployment Checklist

## Demo flow

Use a fresh database so the first restaurant created by the UI receives `REST001`. Do not run `npm run seed-demo` before this flow; that optional script reserves `REST001` for ABC Restaurant.

- [ ] Start the local Compose stack, wait for PostgreSQL and API health, then open `http://localhost:8080/login`.
- [ ] Sign in with the bootstrapped administrator account.
- [ ] Add **ABC Restaurant** from the admin UI and confirm the generated code is **REST001**.
- [ ] Select a JPG, PNG, or WebP menu image (5 MB maximum), inspect the preview, and upload it.
- [ ] Open `/display/REST001` on another device or browser window and confirm the active menu and last-updated time.
- [ ] Replace the image from the admin UI and confirm the display changes without a manual refresh.
- [ ] Open `/display/REST002` (or create a second restaurant and display) and verify REST001 updates never alter that display.
- [ ] Disconnect the display device from the network, observe its offline/reconnecting indicator, then reconnect and confirm it recovers automatically.
- [ ] Deactivate the subscription, confirm the prompt, and verify the display shows the inactive message; reactivate it afterward.
- [ ] Show the Docker containers and health states, PostgreSQL restaurant/menu rows, and the uploaded object in the configured storage bucket.

## Cloud demonstration

- [ ] Show the cloud VM and its security group/firewall rules (only SSH, HTTP, and HTTPS inbound; restrict SSH to the presenter’s IP).
- [ ] Show the RDS/PostgreSQL endpoint is private and the application connects using TLS.
- [ ] Show the private S3 bucket, object key, encryption, and public-access block; verify the image is delivered using a short-lived signed URL.
- [ ] Show Docker Compose services and health checks on the VM.
- [ ] Show CloudWatch CPU, memory, disk, VM status checks, and alarm state.
- [ ] Demonstrate the public HTTPS display and a replacement update from a second device.

## API checks

- [ ] `GET /health` reports both `database` and `storage` as `available`.
- [ ] Unauthenticated management requests return `401`; invalid upload content returns `400`; oversized uploads return `413`.
- [ ] `GET /api/display/REST001/stream` responds with `text/event-stream` and `X-Accel-Buffering: no` through the public Nginx endpoint.
- [ ] Confirm the display continues updating through polling if the SSE connection is interrupted.

## Recovery check

- [ ] Take a PostgreSQL snapshot before the demo or deployment change.
- [ ] Verify menu objects are present in S3 and included in the configured bucket lifecycle/replication policy.
- [ ] Record the restore procedure and perform a restore test in a separate database/bucket before calling backups verified.