ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS equipped_nameplate_id text;
