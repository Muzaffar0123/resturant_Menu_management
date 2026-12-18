# Database Design

## Tables

### admins

Stores administrator identity and password hash. `email` is case-insensitively unique. `auth_token_version` invalidates previously issued JWT sessions.

### restaurants

Stores unique `RESTnnn` codes, name, description, address, contact details, restaurant status, subscription status, timestamps, and last menu update. Codes come from `restaurant_code_seq`.

### subscriptions

The existing design stores subscription status directly on `restaurants`, plus `subscription_started_at` and `subscription_expires_at`. This is intentionally retained for compatibility rather than replaced by a parallel duplicate model.

### activity_logs

Stores administrator and restaurant references, action name, JSON details, and timestamp for audit history.

### menus

Stores restaurant foreign key, object key, image URL, original filename, MIME type, file size, active state, and upload timestamp. Deleting a restaurant cascades menu history.

## Constraints

- `restaurants.restaurant_code` is unique and follows `REST` plus at least three digits.
- `admins.email` is case-insensitively unique.
- Subscription and restaurant status are constrained to `active` or `inactive`.
- A partial unique index permits only one active menu per restaurant.
- Menu rows use cascading foreign keys.

## ER diagram

```mermaid
erDiagram
  ADMINS ||--o{ RESTAURANTS : manages
  RESTAURANTS ||--o{ MENUS : has
  ADMINS {
    bigint id PK
    text email UK
    text password_hash
    integer auth_token_version
  }
  RESTAURANTS {
    bigint id PK
    text restaurant_code UK
    text restaurant_name
    text status
    text subscription_status
    timestamptz last_menu_update
  }
  MENUS {
    bigint id PK
    bigint restaurant_id FK
    text object_key UK
    text image_url
    boolean is_active
    timestamptz uploaded_at
  }
```

## Migration safety

Migrations are ordered SQL files applied in transactions and recorded in `schema_migrations`. Existing data is preserved. Migration `003_menu_cloud_fields.sql` adds columns and constraints with safe conditional logic.
