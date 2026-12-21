-- Add message_reads and message_deletions to the realtime publication
-- so that postgres_changes subscriptions on these tables actually fire.
-- Without this, the ChatRoom's channel subscription fails silently
-- and message INSERT events are never delivered to the client.

ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reads;
ALTER PUBLICATION supabase_realtime ADD TABLE public.message_deletions;
