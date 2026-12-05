BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.maintenance
  ADD COLUMN IF NOT EXISTS linked_parts JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS used_part_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[];

CREATE TABLE IF NOT EXISTS public.maintenance_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  maintenance_id UUID NOT NULL REFERENCES public.maintenance(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('application/pdf','image/jpeg','image/png','image/webp')),
  content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2500000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS maintenance_receipts_service_idx ON public.maintenance_receipts (maintenance_id, created_at);

ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS recommended_part JSONB;
ALTER TABLE public.parts ADD COLUMN IF NOT EXISTS source_community_post_id UUID
  REFERENCES public.community_posts(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS parts_community_source_idx ON public.parts (user_id, source_community_post_id)
  WHERE source_community_post_id IS NOT NULL;

COMMIT;
