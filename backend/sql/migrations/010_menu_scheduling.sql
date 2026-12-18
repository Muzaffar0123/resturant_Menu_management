ALTER TABLE menus
  ADD COLUMN IF NOT EXISTS scheduled_start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS scheduled_end_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS frozen_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS menus_schedule_expiry_idx
  ON menus (scheduled_end_at)
  WHERE scheduled_end_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS menus_schedule_start_idx
  ON menus (scheduled_start_at)
  WHERE scheduled_start_at IS NOT NULL;
