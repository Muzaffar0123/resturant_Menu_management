DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM restaurants
    GROUP BY lower(btrim(restaurant_name))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add restaurant uniqueness constraints: duplicate restaurant names exist. Resolve them before rerunning migrations.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM restaurants
    WHERE contact_email IS NOT NULL
    GROUP BY lower(btrim(contact_email))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add restaurant uniqueness constraints: duplicate contact emails exist. Resolve them before rerunning migrations.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM restaurants
    WHERE contact_phone IS NOT NULL
    GROUP BY contact_phone
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add restaurant uniqueness constraints: duplicate contact phones exist. Resolve them before rerunning migrations.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION validate_restaurant_contact_details()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW.contact_phone IS NOT DISTINCT FROM OLD.contact_phone
    AND NEW.contact_email IS NOT DISTINCT FROM OLD.contact_email
    AND NEW.address IS NOT DISTINCT FROM OLD.address THEN
    RETURN NEW;
  END IF;

  IF NEW.contact_phone IS NULL OR NEW.contact_phone !~ '^[0-9]{11}$' THEN
    RAISE EXCEPTION 'Contact phone must contain exactly 11 digits.'
      USING ERRCODE = '23514', CONSTRAINT = 'restaurants_contact_details_valid';
  END IF;
  IF NEW.contact_email IS NULL
    OR NEW.contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Contact email must be valid.'
      USING ERRCODE = '23514', CONSTRAINT = 'restaurants_contact_details_valid';
  END IF;
  IF NEW.address IS NULL OR length(btrim(NEW.address)) = 0 THEN
    RAISE EXCEPTION 'Restaurant address is required.'
      USING ERRCODE = '23514', CONSTRAINT = 'restaurants_contact_details_valid';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS restaurants_contact_details_validation ON restaurants;
CREATE TRIGGER restaurants_contact_details_validation
BEFORE INSERT OR UPDATE ON restaurants
FOR EACH ROW EXECUTE FUNCTION validate_restaurant_contact_details();

DROP INDEX IF EXISTS restaurants_name_unique_idx;
DROP INDEX IF EXISTS restaurants_email_unique_idx;
DROP INDEX IF EXISTS restaurants_phone_unique_idx;

CREATE UNIQUE INDEX IF NOT EXISTS restaurants_name_unique
  ON restaurants (lower(btrim(restaurant_name)));

CREATE UNIQUE INDEX IF NOT EXISTS restaurants_contact_email_unique
  ON restaurants (lower(btrim(contact_email)));

CREATE UNIQUE INDEX IF NOT EXISTS restaurants_contact_phone_unique
  ON restaurants (contact_phone)
  WHERE contact_phone IS NOT NULL;
