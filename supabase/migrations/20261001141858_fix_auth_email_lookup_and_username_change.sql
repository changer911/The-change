-- 1. Create a SECURITY DEFINER function to look up auth email by username.
--    This lets the client sign in with the correct email even if the user
--    changed their username after signup (the auth.email stays the original).
CREATE OR REPLACE FUNCTION public.get_auth_email_by_username(p_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_email text;
BEGIN
  SELECT p.id INTO v_uid
  FROM public.profiles p
  WHERE p.username = trim(p_username)
  LIMIT 1;

  IF v_uid IS NULL THEN
    -- Try case-insensitive match as fallback
    SELECT p.id INTO v_uid
    FROM public.profiles p
    WHERE lower(p.username) = lower(trim(p_username))
    LIMIT 1;
  END IF;

  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = v_uid;
  RETURN v_email;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_auth_email_by_username(text) TO authenticated, anon;

-- 2. Update change_username to also update the auth email so that
--    password login continues to work after a username change.
CREATE OR REPLACE FUNCTION public.change_username(p_new_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_current_uid uuid := auth.uid();
  v_clean_username text;
  v_existing text;
  v_new_email text;
BEGIN
  IF v_current_uid IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to change your username.';
  END IF;

  v_clean_username := trim(p_new_username);
  IF v_clean_username = '' OR length(v_clean_username) < 2 THEN
    RAISE EXCEPTION 'Username must be at least 2 characters.';
  END IF;
  IF length(v_clean_username) > 30 THEN
    RAISE EXCEPTION 'Username must be 30 characters or fewer.';
  END IF;

  SELECT username INTO v_existing FROM public.profiles
  WHERE username = v_clean_username AND id <> v_current_uid LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'That username is already taken.';
  END IF;

  UPDATE public.profiles SET username = v_clean_username WHERE id = v_current_uid;

  -- Update the auth email to match the new username
  v_new_email := lower(v_clean_username) || '@chat.local';
  UPDATE auth.users SET email = v_new_email WHERE id = v_current_uid;

  UPDATE auth.users SET raw_user_meta_data = jsonb_set(
    COALESCE(raw_user_meta_data, '{}'::jsonb),
    '{username}',
    to_jsonb(v_clean_username)
  ) WHERE id = v_current_uid;

  RETURN v_clean_username;
END;
$$;
