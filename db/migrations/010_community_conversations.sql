BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.community_posts
  ADD COLUMN IF NOT EXISTS accepted_comment_id UUID REFERENCES public.community_comments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS community_posts_accepted_comment_idx
  ON public.community_posts (accepted_comment_id) WHERE accepted_comment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.community_reply_notices (
  comment_id UUID PRIMARY KEY REFERENCES public.community_comments(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS community_reply_notices_recipient_idx
  ON public.community_reply_notices (recipient_id, created_at DESC, comment_id DESC);

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS maintenance_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS community_replies BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
