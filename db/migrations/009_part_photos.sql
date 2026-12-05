BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.parts
  ADD COLUMN IF NOT EXISTS manual_photo BYTEA CHECK (octet_length(manual_photo) BETWEEN 5 AND 600000),
  ADD COLUMN IF NOT EXISTS manual_photo_version UUID
    CONSTRAINT parts_manual_photo_version CHECK ((manual_photo IS NULL) = (manual_photo_version IS NULL));

COMMIT;
