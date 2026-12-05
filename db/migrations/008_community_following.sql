BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.community_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60)
);

ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS page_id UUID REFERENCES public.community_pages(id);

CREATE TABLE IF NOT EXISTS public.community_follows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_user_id TEXT NOT NULL,
  author_user_id TEXT,
  page_id UUID REFERENCES public.community_pages(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 60),
  CHECK (num_nonnulls(author_user_id, page_id) = 1),
  CHECK (follower_user_id <> author_user_id),
  UNIQUE NULLS NOT DISTINCT (follower_user_id, author_user_id, page_id)
);

CREATE INDEX IF NOT EXISTS community_follows_page_idx ON public.community_follows (page_id, follower_user_id) WHERE page_id IS NOT NULL;

COMMIT;
