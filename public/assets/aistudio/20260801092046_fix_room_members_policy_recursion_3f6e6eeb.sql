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