/*
# Add profile pictures and direct messages (DMs)

## Overview
1. Adds an avatar_url column to profiles so users can upload profile pictures.
2. Adds DM support columns to rooms (dm_participant_a, dm_participant_b)
   to mark a room as a private 1-on-1 chat between exactly two users.
3. Creates a storage bucket "avatars" for profile picture uploads.
4. Adds a start_dm RPC that creates (or reuses) a DM room between two users.
5. Updates rooms SELECT/INSERT policies so DM rooms are only visible to the
   two participants, and only they can insert messages into them.

## 1. profiles table
- New column: avatar_url (text, nullable) — public URL of the avatar in storage.

## 2. rooms table
- New columns:
  - dm_participant_a (uuid, nullable) — first participant's profile id
  - dm_participant_b (uuid, nullable) — second participant's profile id
- When both are non-null, the room is a DM room (not a regular room).
- Added an index on (dm_participant_a, dm_participant_b) for fast DM lookups.

## 3. Storage
- New bucket "avatars" (public, 2MB file size limit).
- Storage policies: authenticated users can upload to their own folder,
  everyone can read avatars (public bucket).

## 4. start_dm function
- Takes p_other_user_id (uuid).
- Looks up the caller's profile id via auth.uid().
- Checks if a DM room already exists between the two users (in either
  direction). If so, returns it.
- Otherwise creates a new room with is_public=false, no join_code needed,
  and adds both users to room_members.
- The room name is set to the other user's username for display.

## 5. Policy changes
- rooms SELECT: now also allows users who are a DM participant.
- rooms INSERT: now also allows creating DM rooms where caller is a
  participant.
- messages INSERT: now also allows DM participants to send messages in
  their own DM rooms.
- messages SELECT: now also allows DM participants to read their DM
  messages.
- room_members INSERT: the start_dm function uses SECURITY DEFINER so it
  can insert both members. Regular users can still insert themselves
  via create_room (which is also SECURITY DEFINER).

## 6. Important notes
- No data is lost — all new columns are nullable additions.
- DM rooms are private: only the two participants can see or chat in them.
- The create_room function is unchanged — it still works for regular rooms.
- The start_dm function is SECURITY DEFINER so it can create the room and
  add both members in one atomic call, without requiring the caller to
  have INSERT on room_members.
*/

-- ===== 1. Add avatar_url to profiles =====
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url text;

-- ===== 2. Add DM columns to rooms =====
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS dm_participant_a uuid REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS dm_participant_b uuid REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_rooms_dm_participants ON rooms (dm_participant_a, dm_participant_b)
  WHERE dm_participant_a IS NOT NULL;

-- ===== 3. Storage bucket for avatars =====
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('avatars', 'avatars', true, 2097152)
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 2097152;

-- Storage policies: authenticated users can upload to their own folder
DROP POLICY IF EXISTS "avatar_upload_own" ON storage.objects;
CREATE POLICY "avatar_upload_own"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatar_update_own" ON storage.objects;
CREATE POLICY "avatar_update_own"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatar_delete_own" ON storage.objects;
CREATE POLICY "avatar_delete_own"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatar_read_all" ON storage.objects;
CREATE POLICY "avatar_read_all"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'avatars');

-- ===== 4. start_dm function =====
CREATE OR REPLACE FUNCTION public.start_dm(p_other_user_id uuid)
RETURNS rooms
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_room rooms;
  v_my_id uuid;
  v_a uuid;
  v_b uuid;
  v_other_username text;
BEGIN
  v_my_id := auth.uid();
  IF v_my_id IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to start a DM';
  END IF;
  IF v_my_id = p_other_user_id THEN
    RAISE EXCEPTION 'Cannot start a DM with yourself';
  END IF;

  -- Normalize so the smaller uuid is always participant_a
  IF v_my_id < p_other_user_id THEN
    v_a := v_my_id;
    v_b := p_other_user_id;
  ELSE
    v_a := p_other_user_id;
    v_b := v_my_id;
  END IF;

  -- Check if a DM room already exists
  SELECT * INTO v_room
  FROM rooms
  WHERE dm_participant_a = v_a AND dm_participant_b = v_b;

  IF FOUND THEN
    RETURN v_room;
  END IF;

  -- Get the other user's username for the room name
  SELECT username INTO v_other_username FROM profiles WHERE id = p_other_user_id;
  IF v_other_username IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  -- Create the DM room
  INSERT INTO rooms (name, join_code, is_public, owner_id, dm_participant_a, dm_participant_b)
  VALUES (v_other_username, public.generate_join_code(), false, v_my_id, v_a, v_b)
  RETURNING * INTO v_room;

  -- Add both users as members
  INSERT INTO room_members (room_id, user_id) VALUES (v_room.id, v_a);
  INSERT INTO room_members (room_id, user_id) VALUES (v_room.id, v_b);

  RETURN v_room;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.start_dm(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_dm(uuid) TO authenticated;

-- ===== 5. Update rooms SELECT policy to include DM participants =====
DROP POLICY IF EXISTS "select_visible_rooms" ON rooms;
CREATE POLICY "select_visible_rooms"
ON rooms FOR SELECT
TO authenticated
USING (
  owner_id = auth.uid()
  OR is_public
  OR (EXISTS (
    SELECT 1 FROM room_members
    WHERE room_members.room_id = rooms.id
    AND room_members.user_id = auth.uid()
  ))
  OR dm_participant_a = auth.uid()
  OR dm_participant_b = auth.uid()
);

-- ===== 6. Update rooms INSERT policy to allow DM room creation =====
DROP POLICY IF EXISTS "insert_own_room" ON rooms;
CREATE POLICY "insert_own_room"
ON rooms FOR INSERT
TO authenticated
WITH CHECK (
  owner_id = auth.uid()
  AND (
    -- Public rooms: only 'owner' username
    (is_public AND dm_participant_a IS NULL AND EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.username = 'owner'
    ))
    -- Private regular rooms: any authenticated user
    OR (NOT is_public AND dm_participant_a IS NULL)
    -- DM rooms: caller must be one of the participants
    OR (NOT is_public AND dm_participant_a IS NOT NULL AND (dm_participant_a = auth.uid() OR dm_participant_b = auth.uid()))
  )
);

-- ===== 7. Update messages INSERT policy to allow DM participants =====
DROP POLICY IF EXISTS "insert_own_messages" ON messages;
CREATE POLICY "insert_own_messages"
ON messages FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM rooms
    WHERE rooms.id = messages.room_id
    AND (
      -- Public rooms: only the "owner" username can send
      (rooms.is_public AND rooms.dm_participant_a IS NULL AND EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid()
        AND profiles.username = 'owner'
      ))
      -- Private rooms: owner or any member can send
      OR (NOT rooms.is_public AND rooms.dm_participant_a IS NULL AND (
        rooms.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM room_members
          WHERE room_members.room_id = rooms.id
          AND room_members.user_id = auth.uid()
        )
      ))
      -- DM rooms: either participant can send
      OR (NOT rooms.is_public AND rooms.dm_participant_a IS NOT NULL AND (
        rooms.dm_participant_a = auth.uid() OR rooms.dm_participant_b = auth.uid()
      ))
    )
  )
);

-- ===== 8. Update messages SELECT policy to allow DM participants =====
DROP POLICY IF EXISTS "select_all_messages" ON messages;
CREATE POLICY "select_all_messages"
ON messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM rooms
    WHERE rooms.id = messages.room_id
    AND (
      rooms.owner_id = auth.uid()
      OR rooms.is_public
      OR (EXISTS (
        SELECT 1 FROM room_members
        WHERE room_members.room_id = rooms.id
        AND room_members.user_id = auth.uid()
      ))
      OR rooms.dm_participant_a = auth.uid()
      OR rooms.dm_participant_b = auth.uid()
    )
  )
);