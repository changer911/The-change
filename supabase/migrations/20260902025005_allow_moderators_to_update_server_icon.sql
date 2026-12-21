/*
# Allow moderators to update server icons

1. Changes
- Updates the `update_server_icon` function to allow both server owners AND moderators (owner, U00T, ZR2, Prygz_24) to change server icons.
- Updates the `rename_server` function to allow moderators as well.
2. Security
- Moderators are identified by username check in the SECURITY DEFINER function.
- No changes to RLS policies.
*/

CREATE OR REPLACE FUNCTION update_server_icon(p_room_id uuid, p_icon_url text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  is_moderator boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
    AND lower(username) IN ('owner', 'u00t', 'zr2', 'prygz_24')
  ) INTO is_moderator;

  IF NOT is_moderator AND NOT EXISTS (
    SELECT 1 FROM rooms WHERE id = p_room_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE rooms SET icon_url = p_icon_url WHERE id = p_room_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION update_server_icon(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION update_server_icon(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION rename_server(p_room_id uuid, p_new_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  is_moderator boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
    AND lower(username) IN ('owner', 'u00t', 'zr2', 'prygz_24')
  ) INTO is_moderator;

  IF NOT is_moderator AND NOT EXISTS (
    SELECT 1 FROM rooms WHERE id = p_room_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_new_name IS NULL OR length(trim(p_new_name)) < 1 THEN
    RAISE EXCEPTION 'Invalid name';
  END IF;
  UPDATE rooms SET name = trim(p_new_name) WHERE id = p_room_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION rename_server(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION rename_server(uuid, text) TO authenticated;
