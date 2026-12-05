BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS photo_background TEXT;
COMMIT;
