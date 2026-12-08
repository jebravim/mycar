BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.mycar_garage_visibility (
  user_id text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  show_vehicle boolean NOT NULL DEFAULT false,
  show_photo boolean NOT NULL DEFAULT false,
  visible_part_ids uuid[] NOT NULL DEFAULT '{}',
  CHECK (NOT show_photo OR show_vehicle)
);

COMMIT;
