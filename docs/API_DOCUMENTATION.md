# API Documentation

## Authentication

- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

JWT is accepted through an HttpOnly cookie or bearer token. Login is rate-limited.

## Restaurants

- `GET /api/restaurants`
- `POST /api/restaurants`
- `GET /api/restaurants/:code`
- `PATCH /api/restaurants/:code`
- `PATCH /api/restaurants/:code/subscription`
- `PATCH /api/restaurants/:code/status`
- `DELETE /api/restaurants/:code`

All restaurant routes require administrator authentication.

Restaurant creation requires a name, contact phone, contact email, and address.
The phone must contain exactly 11 digits. Restaurant names and contact emails
are unique without regard to letter case; contact phone numbers are unique.
Duplicate details return HTTP 409. Descriptions are optional.
Existing records are not assigned invented contact details; update incomplete
legacy records with valid details before editing their contact information.

## Menus

- `GET /api/restaurants/:code/menus`
- `POST /api/restaurants/:code/menu`
- `PUT /api/restaurants/:code/menu` (replace the active menu)
- `GET /api/restaurants/:code/menu/history`
- `GET /api/restaurants/:code/menu` (latest active menu)
- `DELETE /api/restaurants/:code/menus/:menuId`

Menu uploads use multipart field `image`. Allowed types: JPEG, PNG, WebP. Maximum size: 5 MB by default, configurable from 1 to 5 MB with `MAX_UPLOAD_MB`.

## Public display

- `GET /api/display/:code`
- `GET /api/display/:code/menu`
- `GET /api/display/:code/stream`
- `GET /api/display/:code/events` (stream compatibility alias)

## Compatible menu routes

- `POST /api/restaurants/:code/menus`
- `GET /api/restaurants/:code/menus/active`
- `PUT /api/restaurants/:code/menus/:menuId`
- `GET /api/restaurants/activity`

Public routes do not require administrator authentication and do not return internal object storage keys.

## Statistics and health

- `GET /api/stats`
- `GET /health`
- `GET /health/database`

## Error format

Errors use JSON: `{ "error": "Human-readable message." }`. Validation uses 400, authentication 401, forbidden inactive state 403, missing resources 404, conflicts 409, and server failures 500.
