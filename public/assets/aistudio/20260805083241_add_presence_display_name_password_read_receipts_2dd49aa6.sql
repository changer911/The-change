/*
# Add presence status, display name, change_password, and message read receipts

## Overview
1. Adds `status` and `display_name` columns to the `profiles` table so users
   can set a Discord-style presence (online / offline / dnd) and a display
   name separate from their login username.
2. Adds `change_password` and `change_display_name` SECURITY DEFINER RPCs.
3. Creates a `message_reads` table to track which users have read which
   messages, enabling WhatsApp-style read receipts (checkmarks).
4. Adds `get_message_read_count` RPC so the sender can see how many OTHER
   users in the room have read their message.

## 1. Modified Tables

### profiles
- status (text, default 'offline') — one of 'online', 'offline', 'dnd'
- display_name (text, nullable) — optional display name shown instead of
  the login username. Falls back to username when null.

## 2. New Tables

### message_reads
- message_id (uuid, references messages ON DELETE CASCADE)
- user_id (uuid, references auth.users ON DELETE CASCADE)
- read_at (timestamptz, default now())
- Primary key: (message_id, user_id)
Purpose: one row per (message, reader) pair. A message is "read" when
at least one other room member has a row here.

## 3. Security (RLS)

### message_reads
- Enable RLS.
- SELECT: authenticated users can read read-receipts for messages in
  rooms they can see (all rooms are visible to authenticated users in
  this app, so this is effectively `USING (true)` — intentionally shared).
- INSERT: authenticated users can insert only their own read rows
  (auth.uid() = user_id).
- DELETE: authenticated users can delete only their own read rows.

### profiles (updated policies)
- The existing update_own_profile policy already allows users to update
  their own row, which covers status and display_name updates done
  directly by the client. No new policy needed.

## 4. New Functions

### change_password(p_new_password text)
- SECURITY DEFINER function that changes the calling user's password
  by updating auth.users.encrypted_password. Uses the crypt() function
  from pgcrypto with bf (blowfish) hashing, matching Supabase's default.
- Validates password length >= 6.
- REVOKE from anon, GRANT to authenticated.

### change_display_name(p_display_name text)
- SECURITY DEFINER function that updates profiles.display_name for the
  calling user. Pass NULL or empty string to clear the display name
  (falls back to username). Validates max length 30.
- REVOKE from anon, GRANT to authenticated.

### get_message_read_count(p_message_id uuid)
- SECURITY DEFINER function that returns the count of OTHER users
  (excluding the message sender) who have read the given message.
- GRANT to authenticated.

## 5. Notes
- The change_password function uses pgcrypto's crypt() with gen_salt('bf')
  which is compatible with Supabase Auth's password hashing.
- message_reads uses a simple upsert from the client when a user opens
  a room — the ChatRoom component will insert read rows for all messages
  not sent by the current user.
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'offline',
  ADD COLUMN IF NOT EXISTS display_name text;

CREATE TABLE IF NOT EXISTS message_reads (
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

ALTER TABLE message_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_message_reads" ON message_reads;
CREATE POLICY "select_all_message_reads"
ON message_reads FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_message_read" ON message_reads;
CREATE POLICY "insert_own_message_read"
ON message_reads FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_message_read" ON message_reads;
CREATE POLICY "delete_own_message_read"
ON message_reads FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS message_reads_message_idx ON message_reads (message_id);

-- change_password RPC
CREATE OR REPLACE FUNCTION public.change_password(p_new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hash text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to change your password.';
  END IF;
  IF length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters.';
  END IF;
  v_hash := crypt(p_new_password, gen_salt('bf'));
  UPDATE auth.users SET encrypted_password = v_hash WHERE id = v_uid;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.change_password(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_password(text) TO authenticated;

-- change_display_name RPC
CREATE OR REPLACE FUNCTION public.change_display_name(p_display_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'You must be signed in.';
  END IF;
  v_clean := trim(p_display_name);
  IF length(v_clean) > 30 THEN
    RAISE EXCEPTION 'Display name must be 30 characters or fewer.';
  END IF;
  IF v_clean = '' THEN
    v_clean := NULL;
  END IF;
  UPDATE public.profiles SET display_name = v_clean WHERE id = v_uid;
  RETURN v_clean;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.change_display_name(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_display_name(text) TO authenticated;

-- get_message_read_count RPC
CREATE OR REPLACE FUNCTION public.get_message_read_count(p_message_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM message_reads mr
  JOIN messages m ON m.id = mr.message_id
  WHERE mr.message_id = p_message_id
    AND mr.user_id <> m.user_id;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_message_read_count(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_message_read_count(uuid) TO authenticated;
