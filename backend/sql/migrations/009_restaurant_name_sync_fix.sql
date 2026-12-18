CREATE OR REPLACE FUNCTION sync_restaurant_legacy_name()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.name IS NULL OR BTRIM(NEW.name) = '' THEN
      NEW.name := NEW.restaurant_name;
    ELSE
      NEW.restaurant_name := NEW.name;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.restaurant_name IS DISTINCT FROM OLD.restaurant_name
      AND NEW.name IS NOT DISTINCT FROM OLD.name THEN
      NEW.name := NEW.restaurant_name;
    ELSE
      NEW.restaurant_name := NEW.name;
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS restaurants_sync_legacy_name ON restaurants;
CREATE TRIGGER restaurants_sync_legacy_name
BEFORE INSERT OR UPDATE ON restaurants
FOR EACH ROW EXECUTE FUNCTION sync_restaurant_legacy_name();
