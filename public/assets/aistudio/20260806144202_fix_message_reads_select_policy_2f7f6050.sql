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
