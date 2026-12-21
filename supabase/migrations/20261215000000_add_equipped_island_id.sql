ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS equipped_island_id text;
