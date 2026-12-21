/*
# Multi-room chat with join codes, membership, and invites

## Overview
Turns the single shared chat into many chat rooms. There is one central
public room ("General") open to every signed-in user. Any user can also
create their own named room, which gets a private 6-character join code.
Other users join a private room either by entering that code or by
accepting an invite from someone already in the room. Messages are now
scoped to a room.

## 1. New Tables

### rooms
- id (uuid, primary key)
- name (text, not null) - room display name
- join_code (text, unique, not null) - 6-char uppercase code
- is_public (boolean, default false) - true for the central open room
- owner_id (uuid, nullable, references auth.users ON DELETE SET NULL) -
  creator. Nullable so the seeded General room (no real owner) is valid.
- created_at (timestamptz, default now())

### room_members
- room_id (uuid, references rooms ON DELETE CASCADE)
- user_id (uuid, references auth.users ON DELETE CASCADE)
- joined_at (timestamptz, default now())
- Primary key (room_id, user_id)

### room_invites
- id, room_id, inviter_id, invitee_id, status (pending/accepted/declined), created_at

## 2. Modified Tables
### messages
- Added room_id (uuid, not null, references rooms, default General room).
  Existing messages backfilled to General.

## 3. Security (RLS)
- rooms: SELECT owner/member/public; INSERT own; UPDATE/DELETE owner.
- room_members: SELECT own or same-room; writes revoked (functions only).
- messages: SELECT/INSERT scoped to visible rooms; UPDATE/DELETE own.
- room_invites: SELECT invitee/inviter; INSERT by members/owner; UPDATE invitee.

## 4. Functions
- generate_join_code(), create_room(), join_room_by_code(), accept_room_invite()
*/

-- ===== Tables =====
CREATE TABLE IF NOT EXISTS rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  join_code text UNIQUE NOT NULL,
  is_public boolean NOT NULL DEFAULT false,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS room_members (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS room_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ===== General room (no real owner; public) =====
INSERT INTO rooms (id, name, join_code, is_public, owner_id)
VALUES ('00000000-0000-0000-0000-000000000001', 'General', 'PUBLIC', true, NULL)
ON CONFLICT (id) DO NOTHING;

-- ===== messages.room_id =====
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS room_id uuid REFERENCES rooms(id) ON DELETE CASCADE;

UPDATE messages SET room_id = '00000000-0000-0000-0000-000000000001' WHERE room_id IS NULL;

ALTER TABLE messages ALTER COLUMN room_id SET NOT NULL;
ALTER TABLE messages ALTER COLUMN room_id SET DEFAULT '00000000-0000-0000-0000-000000000001';

CREATE INDEX IF NOT EXISTS messages_room_created_idx ON messages (room_id, created_at);

-- ===== RLS: rooms =====
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_visible_rooms" ON rooms;
CREATE POLICY "select_visible_rooms"
ON rooms FOR SELECT
TO authenticated
USING (
  owner_id = auth.uid()
  OR is_public
  OR EXISTS (
    SELECT 1 FROM room_members
    WHERE room_members.room_id = rooms.id
    AND room_members.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "insert_own_room" ON rooms;
CREATE POLICY "insert_own_room"
ON rooms FOR INSERT
TO authenticated
WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "update_own_room" ON rooms;
CREATE POLICY "update_own_room"
ON rooms FOR UPDATE
TO authenticated
USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "delete_own_room" ON rooms;
CREATE POLICY "delete_own_room"
ON rooms FOR DELETE
TO authenticated
USING (owner_id = auth.uid());

-- ===== RLS: room_members =====
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_or_member_members" ON room_members;
CREATE POLICY "select_own_or_member_members"
ON room_members FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM room_members rm
    WHERE rm.room_id = room_members.room_id
    AND rm.user_id = auth.uid()
  )
);

REVOKE INSERT, UPDATE, DELETE ON room_members FROM authenticated;

-- ===== RLS: room_invites =====
ALTER TABLE room_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_involved_invites" ON room_invites;
CREATE POLICY "select_involved_invites"
ON room_invites FOR SELECT
TO authenticated
USING (invitee_id = auth.uid() OR inviter_id = auth.uid());

DROP POLICY IF EXISTS "insert_room_invites" ON room_invites;
CREATE POLICY "insert_room_invites"
ON room_invites FOR INSERT
TO authenticated
WITH CHECK (
  inviter_id = auth.uid()
  AND (
    EXISTS (
      SELECT 1 FROM room_members
      WHERE room_members.room_id = room_invites.room_id
      AND room_members.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM rooms
      WHERE rooms.id = room_invites.room_id
      AND rooms.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM rooms
      WHERE rooms.id = room_invites.room_id
      AND rooms.is_public
    )
  )
);

DROP POLICY IF EXISTS "update_own_received_invites" ON room_invites;
CREATE POLICY "update_own_received_invites"
ON room_invites FOR UPDATE
TO authenticated
USING (invitee_id = auth.uid()) WITH CHECK (invitee_id = auth.uid());

-- ===== RLS: messages =====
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
      OR EXISTS (
        SELECT 1 FROM room_members
        WHERE room_members.room_id = rooms.id
        AND room_members.user_id = auth.uid()
      )
    )
  )
);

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
      rooms.owner_id = auth.uid()
      OR rooms.is_public
      OR EXISTS (
        SELECT 1 FROM room_members
        WHERE room_members.room_id = rooms.id
        AND room_members.user_id = auth.uid()
      )
    )
  )
);

DROP POLICY IF EXISTS "update_own_messages" ON messages;
CREATE POLICY "update_own_messages"
ON messages FOR UPDATE
TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_messages" ON messages;
CREATE POLICY "delete_own_messages"
ON messages FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- ===== Functions =====
CREATE OR REPLACE FUNCTION public.generate_join_code()
RETURNS text
LANGUAGE sql
AS $$
  SELECT string_agg(
    substr(
      'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
      floor(random() * 32 + 1)::int,
      1
    ),
    ''
  )
  FROM generate_series(1, 6);
$$;

CREATE OR REPLACE FUNCTION public.create_room(p_name text, p_is_public boolean DEFAULT false)
RETURNS rooms
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_room rooms;
  v_code text;
BEGIN
  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RAISE EXCEPTION 'Room name cannot be empty';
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

REVOKE EXECUTE ON FUNCTION public.create_room FROM anon;
GRANT EXECUTE ON FUNCTION public.create_room TO authenticated;

CREATE OR REPLACE FUNCTION public.join_room_by_code(p_code text)
RETURNS rooms
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_room rooms;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE join_code = upper(btrim(p_code));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid join code';
  END IF;

  INSERT INTO room_members (room_id, user_id)
  VALUES (v_room.id, auth.uid())
  ON CONFLICT (room_id, user_id) DO NOTHING;

  RETURN v_room;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_room_by_code FROM anon;
GRANT EXECUTE ON FUNCTION public.join_room_by_code TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_room_invite(p_invite_id uuid)
RETURNS rooms
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invite room_invites;
  v_room rooms;
BEGIN
  SELECT * INTO v_invite FROM room_invites WHERE id = p_invite_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite not found';
  END IF;
  IF v_invite.invitee_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF v_invite.status <> 'pending' THEN
    RAISE EXCEPTION 'Invite is no longer pending';
  END IF;

  UPDATE room_invites
    SET status = 'accepted'
    WHERE id = p_invite_id AND status = 'pending';

  INSERT INTO room_members (room_id, user_id)
    VALUES (v_invite.room_id, auth.uid())
    ON CONFLICT (room_id, user_id) DO NOTHING;

  SELECT * INTO v_room FROM rooms WHERE id = v_invite.room_id;
  RETURN v_room;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_room_invite FROM anon;
GRANT EXECUTE ON FUNCTION public.accept_room_invite TO authenticated;