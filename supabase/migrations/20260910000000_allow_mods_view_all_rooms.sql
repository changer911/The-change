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
