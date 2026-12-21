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
