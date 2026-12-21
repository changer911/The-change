ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS fireworks_on_send boolean NOT NULL DEFAULT true;
GRANT SELECT (fireworks_on_send), UPDATE (fireworks_on_send) ON public.profiles TO authenticated;