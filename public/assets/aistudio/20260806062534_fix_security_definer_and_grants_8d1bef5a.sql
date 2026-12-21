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
