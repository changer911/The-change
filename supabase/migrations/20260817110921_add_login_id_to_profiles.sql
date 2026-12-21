-- Add a short unique login ID to profiles for passwordless login
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS login_id text;

-- Generate unique 8-char login IDs for existing profiles, retrying on collision
DO $$
DECLARE
  r RECORD;
  new_id text;
  attempts int;
BEGIN
  FOR r IN SELECT id FROM profiles WHERE login_id IS NULL OR login_id = '' LOOP
    attempts := 0;
    LOOP
      new_id := '';
      FOR i IN 1..8 LOOP
        new_id := new_id || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE login_id = new_id);
      attempts := attempts + 1;
      IF attempts > 100 THEN
        -- fallback: append random suffix
        new_id := new_id || floor(random() * 1000)::text;
        EXIT WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE login_id = new_id);
      END IF;
    END LOOP;
    UPDATE profiles SET login_id = new_id WHERE id = r.id;
  END LOOP;
END $$;

-- Add unique index
CREATE UNIQUE INDEX IF NOT EXISTS profiles_login_id_unique ON profiles (login_id) WHERE login_id IS NOT NULL;

-- Add a trigger to auto-generate a login_id on insert if missing
CREATE OR REPLACE FUNCTION generate_login_id()
RETURNS trigger AS $$
BEGIN
  IF NEW.login_id IS NULL OR NEW.login_id = '' THEN
    LOOP
      NEW.login_id := (
        SELECT string_agg(
          substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1),
          ''
        )
        FROM generate_series(1, 8)
      );
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM profiles WHERE login_id = NEW.login_id
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_generate_login_id ON profiles;
CREATE TRIGGER profiles_generate_login_id
  BEFORE INSERT ON profiles
  FOR EACH ROW
  WHEN (NEW.login_id IS NULL)
  EXECUTE FUNCTION generate_login_id();
