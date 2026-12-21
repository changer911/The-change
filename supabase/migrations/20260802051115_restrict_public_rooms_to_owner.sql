/*
# Restrict public rooms to the "owner" user

## Overview
Only the user with username "owner" can:
  1. Create public (central) chat rooms.
  2. Send messages in public rooms.

All other signed-in users can READ public rooms and their messages but
cannot reply. Private rooms (join-code rooms) are unchanged: any
authenticated user can create them, and any member can chat.

## 1. create_room function
- When p_is_public is true, look up the caller's username from profiles.
  If it is not 'owner', raise an exception. This is the server-side gate
  that cannot be bypassed from the client.

## 2. rooms INSERT policy
- Public rooms: only the 'owner' username can insert.
- Private rooms: any authenticated user can insert (unchanged).

## 3. messages INSERT policy
- Public rooms: only the 'owner' username can insert.
- Private rooms: the room owner or any member can insert (unchanged).

## 4. Notes
- The username check uses a subquery against profiles, which has a
  permissive SELECT policy (all authenticated users can read profiles),
  so there is no recursion risk.
- No data is altered or deleted.
- The delete policy (auth.uid() = user_id) is unchanged. In public rooms
  only "owner" will have messages going forward, so only "owner" can
  delete them.
*/

-- ===== 1. create_room: reject public room creation by non-owners =====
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
    IF v_username IS NULL OR v_username <> 'owner' THEN
      RAISE EXCEPTION 'Only the owner can create public rooms';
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

-- ===== 2. rooms INSERT policy: public rooms restricted to "owner" =====
DROP POLICY IF EXISTS "insert_own_room" ON rooms;
CREATE POLICY "insert_own_room"
ON rooms FOR INSERT
TO authenticated
WITH CHECK (
  owner_id = auth.uid()
  AND (
    (is_public AND EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.username = 'owner'
    ))
    OR NOT is_public
  )
);

-- ===== 3. messages INSERT policy: public rooms restricted to "owner" =====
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
      (rooms.is_public AND EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid()
        AND profiles.username = 'owner'
      ))
      -- Private rooms: owner or any member can send
      OR (NOT rooms.is_public AND (
        rooms.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM room_members
          WHERE room_members.room_id = rooms.id
          AND room_members.user_id = auth.uid()
        )
      ))
    )
  )
);