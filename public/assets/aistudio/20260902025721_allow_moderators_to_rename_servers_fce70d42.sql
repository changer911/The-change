/*
# Allow moderators to rename servers

1. Changes
- Updates `rename_server` function to allow moderators (owner, U00T, ZR2, Prygz_24) to rename any server, not just the server owner.
2. Security
- Moderator check uses the same username-based pattern as `moderator_delete_message` and `update_server_icon`.
*/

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
