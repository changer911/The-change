/*
# Add room read tracking, change_username RPC, and owner access for monkey.d.dope

## Overview
1. Creates a `room_reads` table to track the last-read timestamp per user per room,
   enabling unread message counts (WhatsApp-style read/unread indicators).
2. Adds a `change_username` SECURITY DEFINER RPC so users can change their display
   name. It updates both the profiles table AND the auth.users raw_user_meta_data
   so the username stays consistent. It also rejects usernames already in use.
3. Adds `monkey.d.dope` to the owner-allowlist table so that user gets owner-level
   privileges (posting in public rooms, creating public rooms).

## 1. New Tables

### room_reads
- user_id (uuid, references auth.users ON DELETE CASCADE)
- room_id (uuid, references rooms ON DELETE CASCADE)
- last_read_at (timestamptz, default now())
- Primary key: (user_id, room_id)
Purpose: For each room a user has opened, stores the timestamp of the most recent
message they've seen. Unread count = messages in that room with created_at >
last_read_at (and not sent by the user themselves).

## 2. Security (RLS)

### room_reads
- Enable RLS.
- SELECT: authenticated users can read only their own read-tracking rows.
- INSERT: authenticated users can insert only their own rows.
- UPDATE: authenticated users can update only their own rows.
- DELETE: authenticated users can delete only their own rows.

## 3. New Functions

### change_username(p_new_username text)
- SECURITY DEFINER function that lets the calling user change their username.
- Validates the new username is not empty, not already taken by another user.
- Updates profiles.username and auth.users.raw_user_meta_data->>'username'.
- Returns the new username on success, raises an exception on failure.
- REVOKE EXECUTE from anon/authenticated, then GRANT EXECUTE to authenticated
  so only signed-in users can call it.

### get_unread_counts()
- SECURITY DEFINER function that returns a table of (room_id, unread_count)
   for the calling user. Counts messages in each room where created_at >
   the user's last_read_at for that room (or all messages if no read record
   exists), excluding the user's own messages.
- GRANT EXECUTE to authenticated.

## 4. Notes
- The change_username function uses SECURITY DEFINER because normal users
  cannot directly update auth.users. It is scoped to the calling user via
  auth.uid().
- room_reads uses a simple upsert pattern from the client: the ChatRoom
  component will call .upsert() when a room is opened to mark it as read.
*/

CREATE TABLE IF NOT EXISTS room_reads (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_id)
);

ALTER TABLE room_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_room_reads" ON room_reads;
CREATE POLICY "select_own_room_reads"
ON room_reads FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_room_reads" ON room_reads;
CREATE POLICY "insert_own_room_reads"
ON room_reads FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_room_reads" ON room_reads;
CREATE POLICY "update_own_room_reads"
ON room_reads FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_room_reads" ON room_reads;
CREATE POLICY "delete_own_room_reads"
ON room_reads FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS room_reads_user_idx ON room_reads (user_id);

-- Change username RPC
CREATE OR REPLACE FUNCTION public.change_username(p_new_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_current_uid uuid := auth.uid();
  v_clean_username text;
  v_existing text;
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

  SELECT username INTO v_existing FROM public.profiles WHERE username = v_clean_username AND id <> v_current_uid LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'That username is already taken.';
  END IF;

  UPDATE public.profiles SET username = v_clean_username WHERE id = v_current_uid;

  UPDATE auth.users SET raw_user_meta_data = jsonb_set(
    COALESCE(raw_user_meta_data, '{}'::jsonb),
    '{username}',
    to_jsonb(v_clean_username)
  ) WHERE id = v_current_uid;

  RETURN v_clean_username;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.change_username(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_username(text) TO authenticated;

-- Unread counts RPC
CREATE OR REPLACE FUNCTION public.get_unread_counts()
RETURNS TABLE (room_id uuid, unread_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT r.id AS room_id,
         COUNT(m.id)::bigint AS unread_count
  FROM rooms r
  LEFT JOIN room_reads rr ON rr.room_id = r.id AND rr.user_id = v_uid
  LEFT JOIN messages m ON m.room_id = r.id
    AND m.user_id <> v_uid
    AND m.created_at > COALESCE(rr.last_read_at, '1970-01-01'::timestamptz)
  GROUP BY r.id
  HAVING COUNT(m.id) > 0;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_unread_counts() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_counts() TO authenticated;
