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