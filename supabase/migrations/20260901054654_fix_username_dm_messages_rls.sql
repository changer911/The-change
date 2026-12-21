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