-- Admin Abuse Events, Permanent Owner & Timed Mod Roles, Dopes Gifting, Room Deletion & Doomsday Animation Toggle

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_permanent_owner boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mod_expires_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS dopes_gifted_today integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dopes_gift_date text NULL,
  ADD COLUMN IF NOT EXISTS disable_doomsday_animations boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.admin_abuse_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz NULL
);

CREATE TABLE IF NOT EXISTS public.dope_gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_abuse_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dope_gifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read admin abuse events" ON public.admin_abuse_events;
CREATE POLICY "Authenticated users read admin abuse events"
  ON public.admin_abuse_events FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users read their dope gifts" ON public.dope_gifts;
CREATE POLICY "Authenticated users read their dope gifts"
  ON public.dope_gifts FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'admin_abuse_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_abuse_events;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_owner_profile(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_uid
      AND (lower(username) = 'owner' OR is_permanent_owner = true)
  );
$$;

-- Tighten room visibility ("All Created Rooms") to Owners ONLY (not Timed Mods)
CREATE OR REPLACE FUNCTION public.is_moderator(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_owner_profile(p_uid);
$$;

CREATE OR REPLACE FUNCTION public.gift_dopes(p_recipient_id uuid, p_amount integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sender public.profiles%ROWTYPE;
  v_recipient public.profiles%ROWTYPE;
  v_today text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  v_gifted integer := 0;
  v_is_owner boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_amount IS NULL OR p_amount < 1 THEN
    RAISE EXCEPTION 'Gift amount must be at least 1 Dope';
  END IF;
  IF p_recipient_id = v_uid THEN
    RAISE EXCEPTION 'You cannot gift Dopes to yourself';
  END IF;

  SELECT * INTO v_sender FROM public.profiles WHERE id = v_uid FOR UPDATE;
  SELECT * INTO v_recipient FROM public.profiles WHERE id = p_recipient_id FOR UPDATE;
  IF v_sender.id IS NULL OR v_recipient.id IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  v_is_owner := lower(v_sender.username) = 'owner' OR v_sender.is_permanent_owner = true;
  v_gifted := CASE WHEN v_sender.dopes_gift_date = v_today THEN COALESCE(v_sender.dopes_gifted_today, 0) ELSE 0 END;

  IF NOT v_is_owner THEN
    IF v_gifted + p_amount > 70 THEN
      RAISE EXCEPTION 'Daily gift limit is 70 Dopes/day (% remaining today)', GREATEST(0, 70 - v_gifted);
    END IF;
    IF COALESCE(v_sender.dopes, 0) < p_amount THEN
      RAISE EXCEPTION 'Not enough Dopes';
    END IF;
    UPDATE public.profiles
      SET dopes = COALESCE(dopes, 0) - p_amount,
          dopes_gifted_today = v_gifted + p_amount,
          dopes_gift_date = v_today
      WHERE id = v_uid;
  ELSE
    UPDATE public.profiles
      SET dopes_gifted_today = v_gifted + p_amount,
          dopes_gift_date = v_today
      WHERE id = v_uid;
  END IF;

  UPDATE public.profiles
    SET dopes = COALESCE(dopes, 0) + p_amount
    WHERE id = p_recipient_id;

  INSERT INTO public.dope_gifts (sender_id, recipient_id, amount)
  VALUES (v_uid, p_recipient_id, p_amount);

  RETURN jsonb_build_object(
    'ok', true,
    'amount', p_amount,
    'recipient_username', v_recipient.username
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_room(p_room_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_room_id = '00000000-0000-0000-0000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Default General room cannot be deleted';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF v_room.id IS NULL THEN
    RETURN false;
  END IF;

  IF v_room.owner_id <> v_uid AND NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only the room creator or an Owner can delete this room';
  END IF;

  DELETE FROM public.rooms WHERE id = p_room_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_user_role(
  p_target_user_id uuid,
  p_permanent_owner boolean DEFAULT NULL,
  p_mod_duration_minutes integer DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_target public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can manage roles';
  END IF;
  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF lower(v_target.username) = 'owner' THEN
    RAISE EXCEPTION 'Primary owner role cannot be modified';
  END IF;

  IF p_permanent_owner IS NOT NULL THEN
    UPDATE public.profiles SET is_permanent_owner = p_permanent_owner WHERE id = p_target_user_id;
  END IF;
  IF p_mod_duration_minutes IS NOT NULL THEN
    UPDATE public.profiles
      SET mod_expires_at = CASE
        WHEN p_mod_duration_minutes <= 0 THEN NULL
        ELSE now() + make_interval(mins => p_mod_duration_minutes)
      END
      WHERE id = p_target_user_id;
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
  RETURN v_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.schedule_admin_abuse(
  p_title text,
  p_starts_at timestamptz,
  p_duration_minutes integer
)
RETURNS public.admin_abuse_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.admin_abuse_events%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can schedule Admin Abuse events';
  END IF;
  IF p_duration_minutes IS NULL OR p_duration_minutes < 1 OR p_duration_minutes > 1440 THEN
    RAISE EXCEPTION 'Duration must be between 1 and 1440 minutes';
  END IF;

  INSERT INTO public.admin_abuse_events (title, starts_at, ends_at, created_by)
  VALUES (
    COALESCE(NULLIF(trim(p_title), ''), 'Admin Abuse Party'),
    COALESCE(p_starts_at, now()),
    COALESCE(p_starts_at, now()) + make_interval(mins => p_duration_minutes),
    v_uid
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.stop_admin_abuse(p_event_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can stop Admin Abuse events';
  END IF;
  UPDATE public.admin_abuse_events
    SET cancelled_at = now()
    WHERE id = p_event_id AND cancelled_at IS NULL;
  RETURN true;
END;
$$;
