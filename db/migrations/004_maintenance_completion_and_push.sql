BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.maintenance
  ADD COLUMN IF NOT EXISTS completed_date DATE,
  ADD COLUMN IF NOT EXISTS completed_mileage INTEGER CHECK (completed_mileage >= 0),
  ADD COLUMN IF NOT EXISTS paid_cost NUMERIC(10,2) CHECK (paid_cost >= 0),
  ADD COLUMN IF NOT EXISTS is_oil_change BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS motul_guide_id TEXT;

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  last_sent_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx ON public.push_subscriptions(user_id);

COMMIT;
