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
