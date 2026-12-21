/*
# Grant owner-level access to additional users

Previously only the username 'owner' could create public rooms and
send messages in them. This migration adds U00T and evanpoops to that
allowlist so they have the same ability.

## Changes
1. create_room function: check caller username against an allowlist
   (owner, U00T, evanpoops) instead of only 'owner'.
2. rooms INSERT policy: public rooms allowed for allowlisted usernames.
3. messages INSERT policy: public rooms allowed for allowlisted usernames.

## No data changes
All changes are to functions and policies only. No columns altered,
no data deleted.
*/

-- ===== 1. create_room: allowlist for public room creation =====
CREATE OR REPLACE FUNCTION public.create_room(p_name text, p_is_public boolean DEFAULT false)
RETURNS rooms
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_room rooms;
  v_code text;
  v_username text;
BEGIN
  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RAISE EXCEPTION 'Room name cannot be empty';
  END IF;

  IF COALESCE(p_is_public, false) THEN
    SELECT username INTO v_username FROM profiles WHERE id = auth.uid();
    IF v_username IS NULL OR v_username NOT IN ('owner', 'U00T', 'evanpoops') THEN
      RAISE EXCEPTION 'Only authorized users can create public rooms';
    END IF;
  END IF;

  LOOP
    v_code := public.generate_join_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM rooms WHERE join_code = v_code);
  END LOOP;

  INSERT INTO rooms (name, join_code, is_public, owner_id)
  VALUES (btrim(p_name), v_code, COALESCE(p_is_public, false), auth.uid())
  RETURNING * INTO v_room;

  INSERT INTO room_members (room_id, user_id) VALUES (v_room.id, auth.uid());

  RETURN v_room;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_room(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_room(text, boolean) TO authenticated;

-- ===== 2. rooms INSERT policy: allowlisted usernames for public rooms =====
DROP POLICY IF EXISTS "insert_own_room" ON rooms;
CREATE POLICY "insert_own_room"
ON rooms FOR INSERT
TO authenticated
WITH CHECK (
  owner_id = auth.uid()
  AND (
    -- Public rooms: only allowlisted usernames
    (is_public AND dm_participant_a IS NULL AND EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.username IN ('owner', 'U00T', 'evanpoops')
    ))
    -- Private regular rooms: any authenticated user
    OR (NOT is_public AND dm_participant_a IS NULL)
    -- DM rooms: caller must be one of the participants
    OR (NOT is_public AND dm_participant_a IS NOT NULL AND (dm_participant_a = auth.uid() OR dm_participant_b = auth.uid()))
  )
);

-- ===== 3. messages INSERT policy: allowlisted usernames for public rooms =====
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
      -- Public rooms: only allowlisted usernames can send
      (rooms.is_public AND rooms.dm_participant_a IS NULL AND EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid()
        AND profiles.username IN ('owner', 'U00T', 'evanpoops')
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