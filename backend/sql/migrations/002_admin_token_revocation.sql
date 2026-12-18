ALTER TABLE admins
  ADD COLUMN IF NOT EXISTS auth_token_version INTEGER NOT NULL DEFAULT 0
  CHECK (auth_token_version >= 0);
