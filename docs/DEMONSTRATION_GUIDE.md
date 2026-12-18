# Demonstration Guide

## Before the presentation

1. Start the application through Docker Compose or the local development commands.
2. Run migrations and create the initial administrator.
3. Prepare REST001 and REST002.
4. Prepare two menu JPG/PNG/WebP files.
5. Open the dashboard and public displays in separate browser windows.

## Demonstration flow

1. Log in with the administrator account.
2. Show database-backed dashboard totals.
3. Add REST001 and REST002.
4. Search and filter restaurants.
5. Open REST001 details.
6. Upload the first menu and show the detail preview.
7. Open `/display/REST001` and verify the image.
8. Replace the menu and verify the display updates without refresh.
9. Confirm REST002 remains unchanged.
10. Show menu history and subscription controls.
11. Deactivate a subscription and show the unavailable display state.

## Architecture explanation

Explain PostgreSQL persistence, sequence-generated codes, S3/local storage abstraction, SSE restaurant isolation, polling fallback, Docker networking, Nginx routing, JWT security, and migration safety.

Do not claim live cloud deployment, CloudWatch monitoring, or S3 usage unless the presenter has public URL and service evidence available during the demonstration.
