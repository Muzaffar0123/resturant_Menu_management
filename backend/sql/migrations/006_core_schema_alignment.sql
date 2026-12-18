SET TIME ZONE 'UTC';

ALTER TABLE admins
  ADD COLUMN IF NOT EXISTS name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS status VARCHAR(16);

UPDATE admins
SET name = COALESCE(NULLIF(BTRIM(display_name), ''), 'System Administrator'),
    status = CASE WHEN is_active THEN 'active' ELSE 'inactive' END,
    display_name = COALESCE(NULLIF(BTRIM(display_name), ''), name, 'System Administrator');

ALTER TABLE admins
  ALTER COLUMN name SET DEFAULT 'System Administrator',
  ALTER COLUMN status SET DEFAULT 'active';

UPDATE admins
SET name = 'System Administrator'
WHERE name IS NULL OR BTRIM(name) = '';

UPDATE admins
SET status = 'active'
WHERE status IS NULL;

ALTER TABLE admins
  ALTER COLUMN name SET NOT NULL,
  ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admins_status_valid'
      AND conrelid = 'admins'::regclass
  ) THEN
    ALTER TABLE admins
      ADD CONSTRAINT admins_status_valid
      CHECK (status IN ('active', 'inactive'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION sync_admin_legacy_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.name IS NULL OR BTRIM(NEW.name) = '' THEN
    NEW.name := COALESCE(NULLIF(BTRIM(NEW.display_name), ''), 'System Administrator');
  END IF;
  IF NEW.status IS NULL THEN
    NEW.status := CASE WHEN NEW.is_active THEN 'active' ELSE 'inactive' END;
  END IF;

  NEW.display_name := NEW.name;
  NEW.is_active := NEW.status = 'active';
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admins_sync_legacy_fields ON admins;
CREATE TRIGGER admins_sync_legacy_fields
BEFORE INSERT OR UPDATE ON admins
FOR EACH ROW EXECUTE FUNCTION sync_admin_legacy_fields();

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS name VARCHAR(120);

UPDATE restaurants
SET name = restaurant_name;

ALTER TABLE restaurants
  ALTER COLUMN name SET DEFAULT '';

UPDATE restaurants
SET name = 'Unnamed Restaurant'
WHERE name IS NULL OR BTRIM(name) = '';

ALTER TABLE restaurants
  ALTER COLUMN name SET NOT NULL;

CREATE OR REPLACE FUNCTION sync_restaurant_legacy_name()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.name IS NULL OR BTRIM(NEW.name) = '' THEN
    NEW.name := NEW.restaurant_name;
  END IF;
  NEW.restaurant_name := NEW.name;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS restaurants_sync_legacy_name ON restaurants;
CREATE TRIGGER restaurants_sync_legacy_name
BEFORE INSERT OR UPDATE ON restaurants
FOR EACH ROW EXECUTE FUNCTION sync_restaurant_legacy_name();

ALTER TABLE menus
  ALTER COLUMN image_url DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS original_file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS content_type VARCHAR(100),
  ADD COLUMN IF NOT EXISTS status VARCHAR(16),
  ADD COLUMN IF NOT EXISTS version BIGINT,
  ADD COLUMN IF NOT EXISTS uploaded_by BIGINT;

UPDATE menus
SET original_file_name = COALESCE(original_file_name, original_name),
    content_type = COALESCE(content_type, mime_type),
    status = CASE WHEN is_active THEN 'active' ELSE 'inactive' END,
    version = COALESCE(version, 1);

ALTER TABLE menus
  ALTER COLUMN status SET DEFAULT 'active',
  ALTER COLUMN version SET DEFAULT 1,
  ADD CONSTRAINT menus_status_valid CHECK (status IN ('active', 'inactive'));

UPDATE menus
SET status = 'active'
WHERE status IS NULL;

UPDATE menus
SET version = 1
WHERE version IS NULL OR version < 1;

ALTER TABLE menus
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN version SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'menus_uploaded_by_fk'
      AND conrelid = 'menus'::regclass
  ) THEN
    ALTER TABLE menus
      ADD CONSTRAINT menus_uploaded_by_fk
      FOREIGN KEY (uploaded_by) REFERENCES admins(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION sync_menu_legacy_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.original_file_name IS NULL THEN
    NEW.original_file_name := NEW.original_name;
  END IF;
  IF NEW.content_type IS NULL THEN
    NEW.content_type := NEW.mime_type;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS NULL THEN
      NEW.status := CASE WHEN NEW.is_active THEN 'active' ELSE 'inactive' END;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.is_active IS DISTINCT FROM OLD.is_active
      AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
      NEW.status := CASE WHEN NEW.is_active THEN 'active' ELSE 'inactive' END;
    ELSIF NEW.status IS DISTINCT FROM OLD.status
      AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN
      NEW.is_active := NEW.status = 'active';
    END IF;
  END IF;

  NEW.original_name := NEW.original_file_name;
  NEW.mime_type := NEW.content_type;
  NEW.is_active := NEW.status = 'active';

  IF TG_OP = 'INSERT' AND (NEW.version IS NULL OR NEW.version < 1) THEN
    SELECT COALESCE(MAX(version), 0) + 1
    INTO NEW.version
    FROM menus
    WHERE restaurant_id = NEW.restaurant_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS menus_sync_legacy_fields ON menus;
CREATE TRIGGER menus_sync_legacy_fields
BEFORE INSERT OR UPDATE ON menus
FOR EACH ROW EXECUTE FUNCTION sync_menu_legacy_fields();

DROP INDEX IF EXISTS menus_one_active_per_restaurant_idx;

CREATE UNIQUE INDEX menus_one_active_per_restaurant_idx
  ON menus (restaurant_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS menu_update_markers (
  restaurant_id BIGINT PRIMARY KEY
    REFERENCES restaurants(id) ON DELETE CASCADE,
  active_menu_id BIGINT
    REFERENCES menus(id) ON DELETE SET NULL,
  active_version BIGINT NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS menu_update_markers_active_menu_idx
  ON menu_update_markers (active_menu_id);

INSERT INTO menu_update_markers (
  restaurant_id,
  active_menu_id,
  active_version,
  last_updated_at
)
SELECT
  r.id,
  m.id,
  COALESCE(m.version, 1),
  COALESCE(m.uploaded_at, r.updated_at)
FROM restaurants r
LEFT JOIN LATERAL (
  SELECT id, version, uploaded_at
  FROM menus
  WHERE restaurant_id = r.id
    AND status = 'active'
  ORDER BY uploaded_at DESC, id DESC
  LIMIT 1
) m ON TRUE
ON CONFLICT (restaurant_id) DO UPDATE
SET active_menu_id = EXCLUDED.active_menu_id,
    active_version = EXCLUDED.active_version,
    last_updated_at = EXCLUDED.last_updated_at;
