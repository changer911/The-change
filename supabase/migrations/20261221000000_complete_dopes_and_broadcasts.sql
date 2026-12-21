-- Ensure dopes economy columns exist on profiles and add admin_abuse_broadcasts table + RPCs

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS dopes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sent_messages_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS owned_designs text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS equipped_design_id text NULL;

CREATE TABLE IF NOT EXISTS public.admin_abuse_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

ALTER TABLE public.admin_abuse_broadcasts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read admin abuse broadcasts" ON public.admin_abuse_broadcasts;
CREATE POLICY "Authenticated users read admin abuse broadcasts"
  ON public.admin_abuse_broadcasts FOR SELECT TO authenticated USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'admin_abuse_broadcasts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_abuse_broadcasts;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.send_admin_abuse_broadcast(
  p_message text,
  p_duration_seconds integer DEFAULT 15
)
RETURNS public.admin_abuse_broadcasts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_row public.admin_abuse_broadcasts%ROWTYPE;
  v_clean text := left(trim(COALESCE(p_message, '')), 180);
  v_secs integer := LEAST(60, GREATEST(5, COALESCE(p_duration_seconds, 15)));
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can send broadcasts';
  END IF;
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Broadcast message cannot be empty';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.admin_abuse_broadcasts (message, sender_id, sender_name, expires_at)
  VALUES (
    v_clean,
    v_uid,
    COALESCE(NULLIF(trim(v_profile.display_name), ''), v_profile.username, 'Owner'),
    now() + make_interval(secs => v_secs)
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_admin_abuse_broadcast()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_owner_profile(v_uid) THEN
    RAISE EXCEPTION 'Only Owners can clear broadcasts';
  END IF;
  UPDATE public.admin_abuse_broadcasts
    SET expires_at = now()
    WHERE expires_at > now();
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.send_admin_abuse_broadcast(text, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.send_admin_abuse_broadcast(text, integer) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.clear_admin_abuse_broadcast() FROM anon;
GRANT EXECUTE ON FUNCTION public.clear_admin_abuse_broadcast() TO authenticated;

-- Auto-confirm internal @chat.local username-only accounts so friends can sign in without email verification
CREATE OR REPLACE FUNCTION public.auto_confirm_chat_local_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NOT NULL AND lower(NEW.email) LIKE '%@chat.local' AND NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_confirm_chat_local_user ON auth.users;
CREATE TRIGGER trg_auto_confirm_chat_local_user
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_confirm_chat_local_user();

