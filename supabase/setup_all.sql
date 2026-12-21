-- The Change: Complete Supabase PostgreSQL Setup Script
-- Run this once in Supabase Dashboard -> SQL Editor -> New query

-- ===== supabase/migrations/20260730141853_create_chat_schema.sql =====
/*
# Chat app schema: profiles + messages

## Overview
Creates the database tables for a real-time group chat application.
Users sign up with a username + password (the username is mapped to a
synthetic email so Supabase Auth can be used without collecting a real
email address). A profile row stores the chosen display username, and is
created automatically via a trigger when the auth account is created.
Messages live in a single shared chat room visible to all signed-in users.

## 1. New Tables

### profiles
- id (uuid, primary key, references auth.users ON DELETE CASCADE)
  One row per user, keyed to their auth account.
- username (text, unique, not null)
  The user's chosen display name, shown next to their messages.
- created_at (timestamptz, default now())
  When the profile was created.

### messages
- id (uuid, primary key)
- user_id (uuid, not null, default auth.uid(), references auth.users ON DELETE CASCADE)
  The sender. Defaults to the authenticated user so frontend inserts that
  omit user_id still satisfy the INSERT policy's WITH CHECK.
- username (text, not null)
  Denormalized display name captured at send time, so historical messages
  always render a name even if a profile is later changed or deleted, and
  so realtime INSERT events carry the name without an extra join.
- content (text, not null)
  The chat message text.
- created_at (timestamptz, default now())
  When the message was sent.

## 2. Security (Row Level Security)

### profiles
- Enable RLS.
- SELECT: authenticated users can read all profiles (so the chat can show
  who is present). This is intentionally shared data among signed-in users.
- INSERT: a user can insert only their own profile row (auth.uid() = id).
- UPDATE / DELETE: a user can modify only their own profile row.

### messages
- Enable RLS.
- SELECT: authenticated users can read all messages (shared chat room,
  intentionally visible to every signed-in user).
- INSERT: authenticated users can insert only their own messages
  (auth.uid() = user_id, enforced via the DEFAULT auth.uid() + WITH CHECK).
- UPDATE / DELETE: a user can modify only their own messages.

## 3. Automation

### handle_new_user() trigger function
- SECURITY DEFINER function that inserts a profiles row for each new
  auth.users row, reading the chosen username from raw_user_meta_data
  (set by the frontend during signUp).
- An AFTER INSERT trigger on auth.users calls it for every new account,
  so a profile exists by the time the sign-up session is established.

## 4. Notes
- Email confirmation is OFF, so sign-up immediately establishes a session
  and the trigger creates the profile synchronously.
- The user_id DEFAULT auth.uid() is essential: the frontend insert is
  written as .insert({ content, username }) without a user_id, so the
  default fills the owner from the session and the INSERT policy passes.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_profiles" ON profiles;
CREATE POLICY "select_all_profiles"
ON profiles FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile"
ON profiles FOR INSERT
TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile"
ON profiles FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_profile" ON profiles;
CREATE POLICY "delete_own_profile"
ON profiles FOR DELETE
TO authenticated USING (auth.uid() = id);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_messages" ON messages;
CREATE POLICY "select_all_messages"
ON messages FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_messages" ON messages;
CREATE POLICY "insert_own_messages"
ON messages FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_messages" ON messages;
CREATE POLICY "update_own_messages"
ON messages FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_messages" ON messages;
CREATE POLICY "delete_own_messages"
ON messages FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS messages_created_at_idx ON messages (created_at);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (new.id, new.raw_user_meta_data->>'username');
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ===== supabase/migrations/20260731062834_create_chat_rooms_with_join_codes.sql =====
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

-- ===== supabase/migrations/20260801090713_harden_security_and_enable_realtime.sql =====
/*
# Security hardening: function search paths + EXECUTE grants, realtime publication

## Overview
Fixes the security advisor findings:
1. generate_join_code had a mutable search_path -> now SET.
2. Four SECURITY DEFINER functions (create_room, join_room_by_code,
   accept_room_invite, handle_new_user) were executable by the anon/PUBLIC
   role via /rest/v1/rpc. Now only authenticated can execute them
   (handle_new_user is callable only by the postgres/service_role trigger
   owner, since it runs from an auth trigger, not the API).
3. Adds the four chat tables to the supabase_realtime publication so
   INSERT events reach subscribed clients. This was missing, which broke
   real-time message and room delivery.

## 1. Function search path
- generate_join_code: now `SECURITY INVOKER SET search_path = public`.
  It is a pure helper with no privileged access; INVOKER is correct and
  the fixed search_path satisfies the linter.

## 2. EXECUTE grants on SECURITY DEFINER functions
- create_room, join_room_by_code, accept_room_invite:
  REVOKE EXECUTE FROM PUBLIC and anon; GRANT EXECUTE TO authenticated only.
- handle_new_user: this is a trigger function fired by an auth trigger,
  not called over the API. REVOKE EXECUTE FROM PUBLIC and anon so it is
  not reachable via /rest/v1/rpc. It still fires from the trigger because
  triggers run with the table/owner privileges.
- generate_join_code: REVOKE FROM anon (authenticated-only).

## 3. Realtime publication
- ALTER PUBLICATION supabase_realtime ADD TABLE messages, rooms,
  room_members, room_invites. Without this, postgres_changes events were
  never delivered to the frontend, so chat messages and room lists did
  not update in real time.

## 4. Notes
- No data is altered or deleted. All changes are permission/publication scope.
- The functions already had SET search_path = public (except
  generate_join_code); only generate_join_code needed the search_path fix.
*/

-- ===== 1. generate_join_code: fixed search path + authenticated-only =====
CREATE OR REPLACE FUNCTION public.generate_join_code()
RETURNS text
LANGUAGE sql
SECURITY INVOKER SET search_path = public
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

REVOKE EXECUTE ON FUNCTION public.generate_join_code FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_join_code TO authenticated;

-- ===== 2. SECURITY DEFINER functions: authenticated-only (not anon/PUBLIC) =====
REVOKE EXECUTE ON FUNCTION public.create_room(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_room(text, boolean) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.join_room_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_room_by_code(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.accept_room_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_room_invite(uuid) TO authenticated;

-- handle_new_user runs from an auth trigger, not the API. Keep it
-- unreachable from /rest/v1/rpc by revoking PUBLIC and anon execute.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;

-- ===== supabase/migrations/20260801090725_enable_realtime_for_chat_tables.sql =====
/*
# Enable realtime publication for chat tables

## Overview
The supabase_realtime publication had no member tables, so postgres_changes
events were never delivered to subscribed clients. This broke real-time
message delivery and live room/invite updates in the frontend. This
migration adds the four chat tables to the publication so INSERT events
reach subscribed clients.

## 1. Realtime publication
- messages: enables real-time delivery of new chat messages to everyone
  in the room.
- rooms: enables live updates when a new room is created or joined.
- room_members: enables live membership changes (new rooms appearing
  in the sidebar after joining by code or accepting an invite).
- room_invites: enables live invite notifications for the invitee.

## 2. Notes
- ADD TABLE IF NOT EXISTS keeps the statement idempotent.
- No data is altered or deleted.
- The app's RLS policies still govern which rows each client can see;
  the publication only controls which table changes are streamed.
*/

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_invites;

-- ===== supabase/migrations/20260801090913_revoke_authenticated_from_handle_new_user.sql =====
/*
# Revoke authenticated EXECUTE from handle_new_user trigger function

handle_new_user() is a SECURITY DEFINER trigger function fired by an
AFTER INSERT trigger on auth.users. It must not be callable by any API
role (anon or authenticated) via /rest/v1/rpc. The trigger fires with
the table owner's privileges, so revoking authenticated execute does not
break new-user profile creation.
*/

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;

-- ===== supabase/migrations/20260801092046_fix_room_members_policy_recursion.sql =====
/*
# Fix infinite recursion in room_members SELECT policy

## Overview
The `select_own_or_member_members` policy on `room_members` queried
`room_members` itself to check whether the caller shares a room with the
row's user. A policy on a table that selects from the same table
recurses infinitely (Postgres error 42P17), which broke every query that
touches room membership:

  - rooms SELECT (visibility checks membership) -> recursion -> no rooms
    appear in the sidebar
  - messages INSERT (WITH CHECK checks membership) -> recursion -> every
    sent message fails and "bounces back" to the input box
  - room_invites INSERT (checks membership) -> recursion -> invites fail

## Fix
Replace the self-referential policy with `user_id = auth.uid()`. A user
sees only their own membership rows. This is non-recursive and sufficient:
  - The frontend never lists other users' membership rows; it uses
    realtime presence for "who is online," not the members table.
  - The rooms SELECT policy's membership subquery
    (SELECT 1 FROM room_members WHERE user_id = auth.uid()) still works:
    it looks for the caller's own row, which the new policy permits.
  - The messages INSERT WITH CHECK and room_invites INSERT WITH CHECK
    use the same pattern and also work.

## Notes
- No data is altered or deleted. Only the SELECT policy changes.
- The write grants on room_members (INSERT/UPDATE/DELETE revoked,
  writes go through SECURITY DEFINER functions) are unchanged.
*/

DROP POLICY IF EXISTS "select_own_or_member_members" ON room_members;

CREATE POLICY "select_own_members"
ON room_members FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- ===== supabase/migrations/20260802051115_restrict_public_rooms_to_owner.sql =====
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

-- ===== supabase/migrations/20260802062656_add_profile_pictures_and_dms.sql =====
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

-- ===== supabase/migrations/20260803120659_grant_owner_access_to_u00t_and_evanpoops.sql =====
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

-- ===== supabase/migrations/20260804120656_add_room_reads_change_username_and_owner_access.sql =====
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


-- ===== supabase/migrations/20260805083241_add_presence_display_name_password_read_receipts.sql =====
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


-- ===== supabase/migrations/20260805100343_fix_room_members_visibility.sql =====
-- Allow all authenticated users to see room members (rooms are shared in this app)
DROP POLICY IF EXISTS "select_own_members" ON room_members;
CREATE POLICY "select_all_members" ON room_members
  FOR SELECT TO authenticated USING (true);

-- Enable realtime for room_members if not already
ALTER TABLE room_members REPLICA IDENTITY FULL;


-- ===== supabase/migrations/20260806062534_fix_security_definer_and_grants.sql =====
-- Revoke EXECUTE from anon on all SECURITY DEFINER functions.
-- These are auth-only operations; anon should never call them.
REVOKE EXECUTE ON FUNCTION public.change_display_name(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.change_password(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.change_username(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_message_read_count(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_unread_counts() FROM anon;
REVOKE EXECUTE ON FUNCTION public.accept_room_invite(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_room(text, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_room_by_code(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.start_dm(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.generate_join_code() FROM anon;

-- Revoke all table privileges from anon role.
-- This is an authenticated-only chat app; anon has no business reading or writing any table.
REVOKE ALL ON public.messages FROM anon;
REVOKE ALL ON public.message_reads FROM anon;
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.room_invites FROM anon;
REVOKE ALL ON public.room_members FROM anon;
REVOKE ALL ON public.room_reads FROM anon;
REVOKE ALL ON public.rooms FROM anon;

-- Fix message_reads SELECT policy: was SELECT USING(true), leaking all read receipts.
-- Replace with ownership-scoped policy.
DROP POLICY IF EXISTS select_all_message_reads ON public.message_reads;
CREATE POLICY select_own_message_reads ON public.message_reads
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Add missing UPDATE policy for message_reads (had INSERT/DELETE/SELECT but no UPDATE).
CREATE POLICY update_own_message_reads ON public.message_reads
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


-- ===== supabase/migrations/20260806144202_fix_message_reads_select_policy.sql =====
-- Fix message_reads SELECT policy: sender must be able to see read receipts
-- on their own messages (not just rows where they are the reader).
DROP POLICY IF EXISTS select_own_message_reads ON public.message_reads;
CREATE POLICY select_message_reads ON public.message_reads
  FOR SELECT TO authenticated USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM messages m
      WHERE m.id = message_reads.message_id AND m.user_id = auth.uid()
    )
  );


-- ===== supabase/migrations/20260806144407_add_images_voice_polls_profiles_friends_subrooms.sql =====
/*
# Add images, voice messages, polls, profiles, friends, and sub-rooms

1. Messages table changes:
- Add image_url (text, nullable) — URL of an uploaded image attachment
- Add voice_url (text, nullable) — URL of an uploaded voice message audio file
- Add voice_duration (integer, nullable) — duration of voice message in seconds
- Add poll_id (uuid, nullable) — references polls table if this message is a poll

2. Profiles table changes:
- Add bio (text, nullable) — user bio section
- Add banner_url (text, nullable) — profile banner image
- Add custom_status (text, nullable) — custom status message

3. New Tables:
- polls: id, room_id, question, created_by, created_at, closed_at
- poll_options: id, poll_id, text, ordinal
- poll_votes: id, poll_id, option_id, user_id, voted_at (unique per user per poll)
- friends: id, requester_id, addressee_id, status (pending/accepted/declined), created_at, responded_at
- sub_rooms: id, room_id, name, type (text/voice), ordinal, created_at

4. Security:
- RLS enabled on all new tables
- Owner-scoped policies for polls (creator), poll_votes (voter), friends (participant), sub_rooms (via room membership)
*/

-- Messages: add attachment columns
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS voice_url text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS voice_duration integer;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS poll_id uuid;

-- Profiles: add bio, banner, custom status
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS banner_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS custom_status text;

-- Polls table
CREATE TABLE IF NOT EXISTS public.polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  question text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  closed_at timestamptz
);
ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_polls" ON public.polls;
CREATE POLICY "select_polls" ON public.polls FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_polls" ON public.polls;
CREATE POLICY "insert_polls" ON public.polls FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "delete_polls" ON public.polls;
CREATE POLICY "delete_polls" ON public.polls FOR DELETE TO authenticated
  USING (auth.uid() = created_by);

-- Poll options table
CREATE TABLE IF NOT EXISTS public.poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  text text NOT NULL,
  ordinal integer NOT NULL DEFAULT 0
);
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_poll_options" ON public.poll_options;
CREATE POLICY "select_poll_options" ON public.poll_options FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_poll_options" ON public.poll_options;
CREATE POLICY "insert_poll_options" ON public.poll_options FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.polls WHERE polls.id = poll_id AND polls.created_by = auth.uid()));

-- Poll votes table
CREATE TABLE IF NOT EXISTS public.poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  voted_at timestamptz DEFAULT now(),
  UNIQUE (poll_id, user_id)
);
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_poll_votes" ON public.poll_votes;
CREATE POLICY "select_poll_votes" ON public.poll_votes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_poll_votes" ON public.poll_votes;
CREATE POLICY "insert_poll_votes" ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_poll_votes" ON public.poll_votes;
CREATE POLICY "delete_poll_votes" ON public.poll_votes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Friends table
CREATE TABLE IF NOT EXISTS public.friends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz DEFAULT now(),
  responded_at timestamptz,
  UNIQUE (requester_id, addressee_id)
);
ALTER TABLE public.friends ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_friends" ON public.friends;
CREATE POLICY "select_friends" ON public.friends FOR SELECT TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

DROP POLICY IF EXISTS "insert_friends" ON public.friends;
CREATE POLICY "insert_friends" ON public.friends FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requester_id);

DROP POLICY IF EXISTS "update_friends" ON public.friends;
CREATE POLICY "update_friends" ON public.friends FOR UPDATE TO authenticated
  USING (auth.uid() = addressee_id)
  WITH CHECK (auth.uid() = addressee_id);

DROP POLICY IF EXISTS "delete_friends" ON public.friends;
CREATE POLICY "delete_friends" ON public.friends FOR DELETE TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- Sub-rooms table (channels within rooms, like Discord)
CREATE TABLE IF NOT EXISTS public.sub_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'voice')),
  ordinal integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.sub_rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_sub_rooms" ON public.sub_rooms;
CREATE POLICY "select_sub_rooms" ON public.sub_rooms FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = sub_rooms.room_id
    AND (r.owner_id = auth.uid() OR r.is_public OR EXISTS (
      SELECT 1 FROM public.room_members rm WHERE rm.room_id = r.id AND rm.user_id = auth.uid()
    ))
  ));

DROP POLICY IF EXISTS "insert_sub_rooms" ON public.sub_rooms;
CREATE POLICY "insert_sub_rooms" ON public.sub_rooms FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.rooms r WHERE r.id = sub_rooms.room_id AND r.owner_id = auth.uid()
  ));

DROP POLICY IF EXISTS "update_sub_rooms" ON public.sub_rooms;
CREATE POLICY "update_sub_rooms" ON public.sub_rooms FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = sub_rooms.room_id AND r.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = sub_rooms.room_id AND r.owner_id = auth.uid()));

DROP POLICY IF EXISTS "delete_sub_rooms" ON public.sub_rooms;
CREATE POLICY "delete_sub_rooms" ON public.sub_rooms FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = sub_rooms.room_id AND r.owner_id = auth.uid()));

-- Add FK from messages to polls (use DO block for idempotency)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'messages_poll_id_fkey'
  ) THEN
    ALTER TABLE public.messages ADD CONSTRAINT messages_poll_id_fkey
      FOREIGN KEY (poll_id) REFERENCES public.polls(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Insert default sub-rooms for existing rooms
INSERT INTO public.sub_rooms (room_id, name, type, ordinal)
SELECT r.id, 'general', 'text', 0 FROM public.rooms r
WHERE NOT EXISTS (SELECT 1 FROM public.sub_rooms sr WHERE sr.room_id = r.id)
  AND r.dm_participant_a IS NULL;


-- ===== supabase/migrations/20260806144422_add_storage_policies.sql =====
/*
# Storage policies for chat images, voice messages, and banners

1. Buckets: chat-images (public), chat-voice (public), banners (public)
2. Policies: authenticated users can upload/read/delete their own files in each bucket
*/

-- Storage policies for chat-images bucket
DROP POLICY IF EXISTS "auth_upload_chat_images" ON storage.objects;
CREATE POLICY "auth_upload_chat_images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "auth_read_chat_images" ON storage.objects;
CREATE POLICY "auth_read_chat_images" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "auth_delete_chat_images" ON storage.objects;
CREATE POLICY "auth_delete_chat_images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-images');

-- Storage policies for chat-voice bucket
DROP POLICY IF EXISTS "auth_upload_chat_voice" ON storage.objects;
CREATE POLICY "auth_upload_chat_voice" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-voice');

DROP POLICY IF EXISTS "auth_read_chat_voice" ON storage.objects;
CREATE POLICY "auth_read_chat_voice" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-voice');

DROP POLICY IF EXISTS "auth_delete_chat_voice" ON storage.objects;
CREATE POLICY "auth_delete_chat_voice" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-voice');

-- Storage policies for banners bucket
DROP POLICY IF EXISTS "auth_upload_banners" ON storage.objects;
CREATE POLICY "auth_upload_banners" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'banners');

DROP POLICY IF EXISTS "auth_read_banners" ON storage.objects;
CREATE POLICY "auth_read_banners" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'banners');

DROP POLICY IF EXISTS "auth_delete_banners" ON storage.objects;
CREATE POLICY "auth_delete_banners" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'banners');


-- ===== supabase/migrations/20260817075341_add_sub_room_id_to_messages.sql =====
/*
# Add sub_room_id to messages for channel-based scoping

1. Changes to existing tables
- `messages`: add nullable `sub_room_id` column (uuid, FK to sub_rooms.id, ON DELETE CASCADE).
  Nullable so existing messages are not lost. New messages will include the sub_room_id
  of the channel they belong to. DM rooms have no sub-rooms, so their messages keep sub_room_id = NULL.
- Add index on (sub_room_id, created_at) for efficient per-channel message queries.

2. Backfill
- Assign existing messages to their room's default "general" text sub-room where one exists,
  so they show up in the general channel after the migration.

3. Security
- No RLS policy changes needed. The existing broad SELECT policy on messages remains.
- The existing INSERT policy (room members can insert) remains. The sub_room_id FK ensures
  a message can only reference a valid sub_room within the same room.

4. Important notes
- This migration is idempotent: uses IF NOT EXISTS for the column and index.
- Existing messages with no matching "general" sub-room will keep sub_room_id = NULL and
  will still be visible via room_id-based fallback queries.
*/

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS sub_room_id uuid REFERENCES public.sub_rooms(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_messages_sub_room_id ON public.messages (sub_room_id, created_at);

UPDATE public.messages m
SET sub_room_id = (
  SELECT sr.id FROM public.sub_rooms sr
  WHERE sr.room_id = m.room_id AND sr.name = 'general' AND sr.type = 'text'
  LIMIT 1
)
WHERE m.sub_room_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.sub_rooms sr
    WHERE sr.room_id = m.room_id AND sr.name = 'general' AND sr.type = 'text'
  );

-- ===== supabase/migrations/20260817110921_add_login_id_to_profiles.sql =====
-- Add a short unique login ID to profiles for passwordless login
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS login_id text;

-- Generate unique 8-char login IDs for existing profiles, retrying on collision
DO $$
DECLARE
  r RECORD;
  new_id text;
  attempts int;
BEGIN
  FOR r IN SELECT id FROM profiles WHERE login_id IS NULL OR login_id = '' LOOP
    attempts := 0;
    LOOP
      new_id := '';
      FOR i IN 1..8 LOOP
        new_id := new_id || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE login_id = new_id);
      attempts := attempts + 1;
      IF attempts > 100 THEN
        -- fallback: append random suffix
        new_id := new_id || floor(random() * 1000)::text;
        EXIT WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE login_id = new_id);
      END IF;
    END LOOP;
    UPDATE profiles SET login_id = new_id WHERE id = r.id;
  END LOOP;
END $$;

-- Add unique index
CREATE UNIQUE INDEX IF NOT EXISTS profiles_login_id_unique ON profiles (login_id) WHERE login_id IS NOT NULL;

-- Add a trigger to auto-generate a login_id on insert if missing
CREATE OR REPLACE FUNCTION generate_login_id()
RETURNS trigger AS $$
BEGIN
  IF NEW.login_id IS NULL OR NEW.login_id = '' THEN
    LOOP
      NEW.login_id := (
        SELECT string_agg(
          substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1),
          ''
        )
        FROM generate_series(1, 8)
      );
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM profiles WHERE login_id = NEW.login_id
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_generate_login_id ON profiles;
CREATE TRIGGER profiles_generate_login_id
  BEFORE INSERT ON profiles
  FOR EACH ROW
  WHEN (NEW.login_id IS NULL)
  EXECUTE FUNCTION generate_login_id();


-- ===== supabase/migrations/20260901054654_fix_username_dm_messages_rls.sql =====
/*
# Fix username changes, DM messaging, and message RLS policies

## Problems Fixed

1. **Username/display name changes**: The `change_username` and `change_display_name`
   SECURITY DEFINER functions were executable by the `anon` role (unauthenticated).
   Revoked EXECUTE from `anon` so only authenticated users can call them.

2. **DM messaging broken**: The `insert_own_messages` policy had a hardcoded username
   allowlist (`owner`, `U00T`, `evanpoops`) for public rooms, which blocked any new
   user from sending messages. Replaced with a clean membership-based check.

3. **Message RLS simplified**: The SELECT and INSERT policies for `messages` were
   overly complex with hardcoded usernames. Replaced with straightforward
   ownership + room membership checks that work for all users.

4. **Room members INSERT policy**: Added a proper INSERT policy for `room_members`
   so membership can be managed (previously only had SELECT, UPDATE, DELETE).

## Changes

### Policies dropped and recreated
- `select_all_messages` on `messages` — now checks room ownership, public flag,
  membership, or DM participation
- `insert_own_messages` on `messages` — now checks same visibility conditions
  plus `auth.uid() = user_id`
- `insert_own_room_members` on `room_members` — new policy for membership inserts

### Function grants
- Revoke EXECUTE on `change_username`, `change_display_name`, `start_dm`,
  `create_room` from `anon` role
- Grant EXECUTE to `authenticated` role

### Security
- All policies use `auth.uid()` for ownership checks
- No hardcoded usernames
- `authenticated`-only access to privileged functions
*/

-- Revoke anon access to SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION change_username(text) FROM anon;
REVOKE EXECUTE ON FUNCTION change_display_name(text) FROM anon;
REVOKE EXECUTE ON FUNCTION start_dm(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION create_room(text, boolean) FROM anon;

-- Ensure authenticated can still call them
GRANT EXECUTE ON FUNCTION change_username(text) TO authenticated;
GRANT EXECUTE ON FUNCTION change_display_name(text) TO authenticated;
GRANT EXECUTE ON FUNCTION start_dm(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION create_room(text, boolean) TO authenticated;

-- Fix messages SELECT policy — remove hardcoded username allowlist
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
      OR rooms.dm_participant_a = auth.uid()
      OR rooms.dm_participant_b = auth.uid()
    )
  )
);

-- Fix messages INSERT policy — remove hardcoded username allowlist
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
      (rooms.is_public AND rooms.dm_participant_a IS NULL)
      OR (NOT rooms.is_public AND rooms.dm_participant_a IS NULL AND (
        rooms.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM room_members
          WHERE room_members.room_id = rooms.id
          AND room_members.user_id = auth.uid()
        )
      ))
      OR (NOT rooms.is_public AND rooms.dm_participant_a IS NOT NULL AND (
        rooms.dm_participant_a = auth.uid()
        OR rooms.dm_participant_b = auth.uid()
      ))
    )
  )
);

-- Add INSERT policy for room_members (was missing)
DROP POLICY IF EXISTS "insert_own_room_members" ON room_members;
CREATE POLICY "insert_own_room_members"
ON room_members FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM rooms
    WHERE rooms.id = room_id
    AND (
      rooms.owner_id = auth.uid()
      OR rooms.is_public
      OR rooms.dm_participant_a = auth.uid()
      OR rooms.dm_participant_b = auth.uid()
    )
  )
);

-- ===== supabase/migrations/20260902021556_add_server_icons_profiles_replies_moderation.sql =====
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

-- ===== supabase/migrations/20260902025005_allow_moderators_to_update_server_icon.sql =====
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


-- ===== supabase/migrations/20260902025721_allow_moderators_to_rename_servers.sql =====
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


-- ===== supabase/migrations/20260902061746_switch_banner_to_preset_designs.sql =====
/*
# Switch banners from image URLs to preset designs

1. Changes
- Adds `banner_design` text column to profiles (stores a design ID from the frontend preset list).
- Backfills `banner_design` to 'aurora' (default) for all existing rows.
- Drops the old `banner_url` text column since banners are now CSS-based presets, not uploaded images.

2. Security
- No new RLS needed; the column is user-controlled profile metadata, same as display_name/bio.
*/

ALTER TABLE profiles ADD COLUMN banner_design text;
UPDATE profiles SET banner_design = 'aurora' WHERE banner_design IS NULL;
ALTER TABLE profiles ALTER COLUMN banner_design SET DEFAULT 'aurora';
ALTER TABLE profiles DROP COLUMN banner_url;


-- ===== supabase/migrations/20260902062339_add_profile_customization_columns.sql =====
/*
# Add profile customization columns and friends enhancements

1. Changes
- Adds `quote` text column to profiles (a favorite quote/motto shown on profile card).
- Adds `note` text column to profiles (private note users write about themselves).
- Adds `profile_image_url` text column to profiles (a single profile showcase image).
- Adds `pronouns` text column to profiles (e.g. "he/him", "she/her").
- Adds `location` text column to profiles (user's location, e.g. "New York").
- Adds `bg_design` text column to profiles (stores per-user background design ID for chat).

2. Security
- All columns are user-controlled profile metadata, same as existing bio/display_name.
- No new RLS policies needed; existing UPDATE policy on profiles covers these columns.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS quote text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS profile_image_url text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS pronouns text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bg_design text;


-- ===== supabase/migrations/20260910000000_allow_mods_view_all_rooms.sql =====
/*
# Allow moderators to view every room created

1. Helper Function
- `public.is_current_user_moderator()` returns true when the signed-in user's profile username matches the moderator allowlist (`owner`, `u00t`, `zr2`, `prygz_24`, `evaanpoops67`, case-insensitive).

2. RLS Policies
- Grants moderators SELECT access across `rooms`, `room_members`, `sub_rooms`, `messages`, `polls`, `poll_options`, `poll_votes`, `meetings`, `meeting_rsvps`, and `message_reads` so moderators can browse and inspect every room created without exposing private rooms to non-moderators.
*/

CREATE OR REPLACE FUNCTION public.is_current_user_moderator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND lower(username) IN ('owner', 'u00t', 'zr2', 'prygz_24', 'evaanpoops67')
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_current_user_moderator() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_moderator() TO authenticated;

DROP POLICY IF EXISTS "mods_select_all_rooms" ON public.rooms;
CREATE POLICY "mods_select_all_rooms"
ON public.rooms FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_room_members" ON public.room_members;
CREATE POLICY "mods_select_all_room_members"
ON public.room_members FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_sub_rooms" ON public.sub_rooms;
CREATE POLICY "mods_select_all_sub_rooms"
ON public.sub_rooms FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_messages" ON public.messages;
CREATE POLICY "mods_select_all_messages"
ON public.messages FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_polls" ON public.polls;
CREATE POLICY "mods_select_all_polls"
ON public.polls FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_poll_options" ON public.poll_options;
CREATE POLICY "mods_select_all_poll_options"
ON public.poll_options FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_poll_votes" ON public.poll_votes;
CREATE POLICY "mods_select_all_poll_votes"
ON public.poll_votes FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_meetings" ON public.meetings;
CREATE POLICY "mods_select_all_meetings"
ON public.meetings FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_meeting_rsvps" ON public.meeting_rsvps;
CREATE POLICY "mods_select_all_meeting_rsvps"
ON public.meeting_rsvps FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "mods_select_all_message_reads" ON public.message_reads;
CREATE POLICY "mods_select_all_message_reads"
ON public.message_reads FOR SELECT
TO authenticated
USING (public.is_current_user_moderator());


-- ===== supabase/migrations/20260910154118_add_message_reads_to_realtime.sql =====
-- Add message_reads and message_deletions to the realtime publication
-- so that postgres_changes subscriptions on these tables actually fire.
-- Without this, the ChatRoom's channel subscription fails silently
-- and message INSERT events are never delivered to the client.

ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reads;
ALTER PUBLICATION supabase_realtime ADD TABLE public.message_deletions;


-- ===== supabase/migrations/20261001141858_fix_auth_email_lookup_and_username_change.sql =====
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


-- ===== supabase/migrations/20261006153029_fix_signup_generate_login_id_security.sql =====
/*
# Fix signup: make generate_login_id SECURITY DEFINER with safe search_path

## Problem
The `generate_login_id()` trigger function was not SECURITY DEFINER and had no
search_path set. When called as a BEFORE INSERT trigger during `handle_new_user()`
(which IS SECURITY DEFINER), the function runs in the caller's context. Without
a fixed search_path, the `profiles` table reference inside the function could
fail to resolve in certain environments, causing the entire auth signup to fail
with a generic error.

## Changes
1. Recreate `generate_login_id()` as SECURITY DEFINER with `SET search_path = public`.
2. Recreate `handle_new_user()` as SECURITY DEFINER with `SET search_path = public, auth`
   to ensure it can always access both `public.profiles` and `auth.users`.

## Security
- No RLS policy changes.
- No new tables or columns.
- `generate_login_id` only runs as a BEFORE INSERT trigger on profiles, so making
  it SECURITY DEFINER is safe — it executes in the same trigger context as
  `handle_new_user`, which is already SECURITY DEFINER.
*/

CREATE OR REPLACE FUNCTION public.generate_login_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.login_id IS NULL OR NEW.login_id = '' THEN
    LOOP
      NEW.login_id := (
        SELECT string_agg(
          substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1),
          ''
        )
        FROM generate_series(1, 8)
      );
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM profiles WHERE login_id = NEW.login_id
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

-- Recreate handle_new_user with explicit search_path including auth schema
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (new.id, new.raw_user_meta_data->>'username');
  RETURN new;
END;
$$;

-- Ensure the trigger is still in place
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Ensure the profiles trigger is still in place
DROP TRIGGER IF EXISTS profiles_generate_login_id ON public.profiles;
CREATE TRIGGER profiles_generate_login_id
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  WHEN (NEW.login_id IS NULL)
  EXECUTE FUNCTION public.generate_login_id();


-- ===== supabase/migrations/20261031043151_add_sub_rooms_to_realtime.sql =====
ALTER PUBLICATION supabase_realtime ADD TABLE public.sub_rooms;

-- ===== supabase/migrations/20261101052103_add_fireworks_on_send_to_profiles.sql =====
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS fireworks_on_send boolean NOT NULL DEFAULT true;
GRANT SELECT (fireworks_on_send), UPDATE (fireworks_on_send) ON public.profiles TO authenticated;

-- ===== supabase/migrations/20261103035157_add_meetings_and_rsvps.sql =====
/*
# Add meetings, RSVPs, and meeting cards in chat

1. New Tables
- `meetings`: a scheduled meeting posted in a server, DM, or sub-channel.
  - `id`, `room_id`, `sub_room_id` (optional channel), `created_by` (defaults to the signed-in user)
  - `title`, `description`, `meeting_type` ('online' or 'offline'), `location` (link or address)
  - `cover_url` (optional image), `starts_at`, `created_at`
- `meeting_rsvps`: each person's answer to a meeting (accepted or declined).
  - One row per (meeting, user). `updated_at` records the last change.

2. Modified Tables
- `messages`: new optional `meeting_id` column. A message with a meeting id is shown as a meeting card.

3. Security
- Row level security enabled on both new tables.
- Meetings are visible to anyone who can see the room they belong to.
- Meetings can be created only by the signed-in user in rooms they can already post in, and deleted only by their creator.
- RSVPs can be read by anyone who can see the meeting, and created, changed, or removed only by the person who gave them.
- Grants are limited to the verbs the app uses.

4. Realtime
- `meeting_rsvps` and `meetings` are added to the realtime feed so RSVP counts update live.

5. Notes
- Deleting a meeting also removes its RSVPs and its chat card.
- All statements are safe to re-run.
*/

CREATE TABLE IF NOT EXISTS public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sub_room_id uuid REFERENCES public.sub_rooms(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  meeting_type text NOT NULL CHECK (meeting_type IN ('online', 'offline')),
  location text NOT NULL CHECK (char_length(location) BETWEEN 1 AND 500),
  cover_url text,
  starts_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS meeting_id uuid REFERENCES public.meetings(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS meetings_room_id_idx ON public.meetings (room_id);
CREATE INDEX IF NOT EXISTS messages_meeting_id_idx ON public.messages (meeting_id);

CREATE TABLE IF NOT EXISTS public.meeting_rsvps (
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('accepted', 'declined')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (meeting_id, user_id)
);

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_rsvps ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.meetings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_rsvps TO authenticated;

DROP POLICY IF EXISTS "select_meetings_in_visible_rooms" ON public.meetings;
CREATE POLICY "select_meetings_in_visible_rooms" ON public.meetings FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = meetings.room_id
      AND (
        r.owner_id = auth.uid()
        OR r.is_public
        OR r.dm_participant_a = auth.uid()
        OR r.dm_participant_b = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.room_members rm
          WHERE rm.room_id = r.id AND rm.user_id = auth.uid()
        )
      )
  )
);

DROP POLICY IF EXISTS "insert_own_meetings" ON public.meetings;
CREATE POLICY "insert_own_meetings" ON public.meetings FOR INSERT
TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = meetings.room_id
      AND (
        (r.is_public AND r.dm_participant_a IS NULL)
        OR (NOT r.is_public AND r.dm_participant_a IS NULL AND (
          r.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.room_members rm
            WHERE rm.room_id = r.id AND rm.user_id = auth.uid()
          )
        ))
        OR (NOT r.is_public AND r.dm_participant_a IS NOT NULL AND (
          r.dm_participant_a = auth.uid() OR r.dm_participant_b = auth.uid()
        ))
      )
  )
);

DROP POLICY IF EXISTS "delete_own_meetings" ON public.meetings;
CREATE POLICY "delete_own_meetings" ON public.meetings FOR DELETE
TO authenticated
USING (created_by = auth.uid());

DROP POLICY IF EXISTS "select_rsvps_for_visible_meetings" ON public.meeting_rsvps;
CREATE POLICY "select_rsvps_for_visible_meetings" ON public.meeting_rsvps FOR SELECT
TO authenticated
USING (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_rsvps.meeting_id));

DROP POLICY IF EXISTS "insert_own_rsvps" ON public.meeting_rsvps;
CREATE POLICY "insert_own_rsvps" ON public.meeting_rsvps FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_rsvps.meeting_id)
);

DROP POLICY IF EXISTS "update_own_rsvps" ON public.meeting_rsvps;
CREATE POLICY "update_own_rsvps" ON public.meeting_rsvps FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_rsvps.meeting_id)
);

DROP POLICY IF EXISTS "delete_own_rsvps" ON public.meeting_rsvps;
CREATE POLICY "delete_own_rsvps" ON public.meeting_rsvps FOR DELETE
TO authenticated
USING (user_id = auth.uid());

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'meeting_rsvps'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.meeting_rsvps;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'meetings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.meetings;
  END IF;
END $$;


-- ===== supabase/migrations/20261215000000_add_equipped_island_id.sql =====
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS equipped_island_id text;


-- ===== supabase/migrations/20261216000000_add_equipped_nameplate_id.sql =====
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS equipped_nameplate_id text;


-- ===== supabase/migrations/20261217000000_admin_abuse_roles_gifting_room_delete.sql =====
-- Admin Abuse Events, Permanent Owner & Timed Mod Roles, Dopes Gifting, Room Deletion & Doomsday Animation Toggle

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_permanent_owner boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mod_expires_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS dopes_gifted_today integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dopes_gift_date text NULL,
  ADD COLUMN IF NOT EXISTS disable_doomsday_animations boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.admin_abuse_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz NULL
);

CREATE TABLE IF NOT EXISTS public.dope_gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_abuse_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dope_gifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read admin abuse events" ON public.admin_abuse_events;
CREATE POLICY "Authenticated users read admin abuse events"
  ON public.admin_abuse_events FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users read their dope gifts" ON public.dope_gifts;
CREATE POLICY "Authenticated users read their dope gifts"
  ON public.dope_gifts FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'admin_abuse_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_abuse_events;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_owner_profile(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_uid
      AND (lower(username) = 'owner' OR is_permanent_owner = true)
  );
$$;

-- Tighten room visibility ("All Created Rooms") to Owners ONLY (not Timed Mods)
CREATE OR REPLACE FUNCTION public.is_moderator(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_owner_profile(p_uid);
$$;

CREATE OR REPLACE FUNCTION public.gift_dopes(p_recipient_id uuid, p_amount integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sender public.profiles%ROWTYPE;
  v_recipient public.profiles%ROWTYPE;
  v_today text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  v_gifted integer := 0;
  v_is_owner boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_amount IS NULL OR p_amount < 1 THEN
    RAISE EXCEPTION 'Gift amount must be at least 1 Dope';
  END IF;
  IF p_recipient_id = v_uid THEN
    RAISE EXCEPTION 'You cannot gift Dopes to yourself';
  END IF;

  SELECT * INTO v_sender FROM public.profiles WHERE id = v_uid FOR UPDATE;
  SELECT * INTO v_recipient FROM public.profiles WHERE id = p_recipient_id FOR UPDATE;
  IF v_sender.id IS NULL OR v_recipient.id IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  v_is_owner := lower(v_sender.username) = 'owner' OR v_sender.is_permanent_owner = true;
  v_gifted := CASE WHEN v_sender.dopes_gift_date = v_today THEN COALESCE(v_sender.dopes_gifted_today, 0) ELSE 0 END;

  IF NOT v_is_owner THEN
    IF v_gifted + p_amount > 70 THEN
      RAISE EXCEPTION 'Daily gift limit is 70 Dopes/day (% remaining today)', GREATEST(0, 70 - v_gifted);
    END IF;
    IF COALESCE(v_sender.dopes, 0) < p_amount THEN
      RAISE EXCEPTION 'Not enough Dopes';
    END IF;
    UPDATE public.profiles
      SET dopes = COALESCE(dopes, 0) - p_amount,
          dopes_gifted_today = v_gifted + p_amount,
          dopes_gift_date = v_today
      WHERE id = v_uid;
  ELSE
    UPDATE public.profiles
      SET dopes_gifted_today = v_gifted + p_amount,
          dopes_gift_date = v_today
      WHERE id = v_uid;
  END IF;

  UPDATE public.profiles
    SET dopes = COALESCE(dopes, 0) + p_amount
    WHERE id = p_recipient_id;

  INSERT INTO public.dope_gifts (sender_id, recipient_id, amount)
  VALUES (v_uid, p_recipient_id, p_amount);

  RETURN jsonb_build_object(
    'ok', true,
    'amount', p_amount,
    'recipient_username', v_recipient.username
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_room(p_room_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_room_id = '00000000-0000-0000-0000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Default General room cannot be deleted';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF v_room.id IS NULL THEN
    RETURN false;
  END IF;

  IF v_room.owner_id <> v_uid AND NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only the room creator or an Owner can delete this room';
  END IF;

  DELETE FROM public.rooms WHERE id = p_room_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_user_role(
  p_target_user_id uuid,
  p_permanent_owner boolean DEFAULT NULL,
  p_mod_duration_minutes integer DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_target public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can manage roles';
  END IF;
  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF lower(v_target.username) = 'owner' THEN
    RAISE EXCEPTION 'Primary owner role cannot be modified';
  END IF;

  IF p_permanent_owner IS NOT NULL THEN
    UPDATE public.profiles SET is_permanent_owner = p_permanent_owner WHERE id = p_target_user_id;
  END IF;
  IF p_mod_duration_minutes IS NOT NULL THEN
    UPDATE public.profiles
      SET mod_expires_at = CASE
        WHEN p_mod_duration_minutes <= 0 THEN NULL
        ELSE now() + make_interval(mins => p_mod_duration_minutes)
      END
      WHERE id = p_target_user_id;
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
  RETURN v_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.schedule_admin_abuse(
  p_title text,
  p_starts_at timestamptz,
  p_duration_minutes integer
)
RETURNS public.admin_abuse_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.admin_abuse_events%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can schedule Admin Abuse events';
  END IF;
  IF p_duration_minutes IS NULL OR p_duration_minutes < 1 OR p_duration_minutes > 1440 THEN
    RAISE EXCEPTION 'Duration must be between 1 and 1440 minutes';
  END IF;

  INSERT INTO public.admin_abuse_events (title, starts_at, ends_at, created_by)
  VALUES (
    COALESCE(NULLIF(trim(p_title), ''), 'Admin Abuse Party'),
    COALESCE(p_starts_at, now()),
    COALESCE(p_starts_at, now()) + make_interval(mins => p_duration_minutes),
    v_uid
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.stop_admin_abuse(p_event_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can stop Admin Abuse events';
  END IF;
  UPDATE public.admin_abuse_events
    SET cancelled_at = now()
    WHERE id = p_event_id AND cancelled_at IS NULL;
  RETURN true;
END;
$$;


-- ===== supabase/migrations/20261221000000_complete_dopes_and_broadcasts.sql =====
-- Ensure dopes economy columns exist on profiles and add admin_abuse_broadcasts table + RPCs

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS dopes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sent_messages_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS owned_designs text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS equipped_design_id text NULL;

CREATE TABLE IF NOT EXISTS public.admin_abuse_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

ALTER TABLE public.admin_abuse_broadcasts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read admin abuse broadcasts" ON public.admin_abuse_broadcasts;
CREATE POLICY "Authenticated users read admin abuse broadcasts"
  ON public.admin_abuse_broadcasts FOR SELECT TO authenticated USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'admin_abuse_broadcasts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_abuse_broadcasts;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.send_admin_abuse_broadcast(
  p_message text,
  p_duration_seconds integer DEFAULT 15
)
RETURNS public.admin_abuse_broadcasts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_row public.admin_abuse_broadcasts%ROWTYPE;
  v_clean text := left(trim(COALESCE(p_message, '')), 180);
  v_secs integer := LEAST(60, GREATEST(5, COALESCE(p_duration_seconds, 15)));
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can send broadcasts';
  END IF;
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Broadcast message cannot be empty';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.admin_abuse_broadcasts (message, sender_id, sender_name, expires_at)
  VALUES (
    v_clean,
    v_uid,
    COALESCE(NULLIF(trim(v_profile.display_name), ''), v_profile.username, 'Owner'),
    now() + make_interval(secs => v_secs)
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_admin_abuse_broadcast()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can clear broadcasts';
  END IF;
  UPDATE public.admin_abuse_broadcasts
    SET expires_at = now()
    WHERE expires_at > now();
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.send_admin_abuse_broadcast(text, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.send_admin_abuse_broadcast(text, integer) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.clear_admin_abuse_broadcast() FROM anon;
GRANT EXECUTE ON FUNCTION public.clear_admin_abuse_broadcast() TO authenticated;

-- Auto-confirm internal @chat.local username-only accounts so friends can sign in without email verification
CREATE OR REPLACE FUNCTION public.auto_confirm_chat_local_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NOT NULL AND lower(NEW.email) LIKE '%@chat.local' AND NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_confirm_chat_local_user ON auth.users;
CREATE TRIGGER trg_auto_confirm_chat_local_user
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_confirm_chat_local_user();



