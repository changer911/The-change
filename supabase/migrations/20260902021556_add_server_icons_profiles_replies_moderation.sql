-- Add server icon, profile customization, message replies, delete-for-me, moderator functions

-- 1. Add server icon_url to rooms
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS icon_url text;

-- 2. Add profile customization fields
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS banner_url text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS custom_status text;

-- 3. Add reply_to to messages
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to uuid REFERENCES messages(id) ON DELETE SET NULL;

-- 4. Add deleted_for_me tracking (per-user delete)
CREATE TABLE IF NOT EXISTS message_deletions (
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
ALTER TABLE message_deletions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "select_own_deletions" ON message_deletions FOR SELECT
  TO authenticated USING (user_id = auth.uid());
CREATE POLICY "insert_own_deletions" ON message_deletions FOR INSERT
  TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "delete_own_deletions" ON message_deletions FOR DELETE
  TO authenticated USING (user_id = auth.uid());

-- 5. Moderator function: delete any message
CREATE OR REPLACE FUNCTION moderator_delete_message(p_message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  msg_room_id uuid;
  msg_user_id uuid;
  is_moderator boolean;
BEGIN
  SELECT room_id, user_id INTO msg_room_id, msg_user_id
  FROM messages WHERE id = p_message_id;
  IF msg_room_id IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
    AND lower(username) IN ('owner', 'u00t', 'zr2', 'prygz_24')
  ) INTO is_moderator;

  IF NOT is_moderator THEN
    RAISE EXCEPTION 'Not authorized to delete this message';
  END IF;

  DELETE FROM messages WHERE id = p_message_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION moderator_delete_message(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION moderator_delete_message(uuid) TO authenticated;

-- 6. Function to update server icon (owner only)
CREATE OR REPLACE FUNCTION update_server_icon(p_room_id uuid, p_icon_url text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM rooms WHERE id = p_room_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE rooms SET icon_url = p_icon_url WHERE id = p_room_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION update_server_icon(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION update_server_icon(uuid, text) TO authenticated;

-- 7. Function to rename server (owner only)
CREATE OR REPLACE FUNCTION rename_server(p_room_id uuid, p_new_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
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

-- 8. Allow authenticated to read icon_url
GRANT SELECT (id, name, join_code, is_public, owner_id, created_at, dm_participant_a, dm_participant_b, icon_url) ON rooms TO authenticated;

-- 9. Allow users to update their own profile bio, banner, custom_status, display_name
REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, bio, banner_url, custom_status, status) ON profiles TO authenticated;

-- 10. Add icon_url to rooms realtime
ALTER TABLE rooms REPLICA IDENTITY FULL;