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
