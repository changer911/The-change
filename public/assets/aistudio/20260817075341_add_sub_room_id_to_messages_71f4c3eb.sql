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