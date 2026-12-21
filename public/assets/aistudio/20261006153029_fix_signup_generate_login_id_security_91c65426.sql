/*
# Fix signup: make generate_login_id SECURITY DEFINER with safe search_path

## Problem
The `generate_login_id()` trigger function was not SECURITY DEFINER and had no
search_path set. When called as a BEFORE INSERT trigger during `handle_new_user()`
(which IS SECURITY DEFINER), the function runs in the caller's context. Without
a fixed search_path, the `profiles` table reference inside the function could
fail to resolve in certain environments, causing the entire auth signup to fail
with a generic error.

## Changes
1. Recreate `generate_login_id()` as SECURITY DEFINER with `SET search_path = public`.
2. Recreate `handle_new_user()` as SECURITY DEFINER with `SET search_path = public, auth`
   to ensure it can always access both `public.profiles` and `auth.users`.

## Security
- No RLS policy changes.
- No new tables or columns.
- `generate_login_id` only runs as a BEFORE INSERT trigger on profiles, so making
  it SECURITY DEFINER is safe — it executes in the same trigger context as
  `handle_new_user`, which is already SECURITY DEFINER.
*/

CREATE OR REPLACE FUNCTION public.generate_login_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

-- Recreate handle_new_user with explicit search_path including auth schema
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (new.id, new.raw_user_meta_data->>'username');
  RETURN new;
END;
$$;

-- Ensure the trigger is still in place
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Ensure the profiles trigger is still in place
DROP TRIGGER IF EXISTS profiles_generate_login_id ON public.profiles;
CREATE TRIGGER profiles_generate_login_id
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  WHEN (NEW.login_id IS NULL)
  EXECUTE FUNCTION public.generate_login_id();
