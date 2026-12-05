BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 60),
  body TEXT NOT NULL CHECK (char_length(body) <= 1500),
  topic TEXT NOT NULL CHECK (topic IN ('geral', 'duvidas', 'manutencao', 'pecas', 'projetos', 'experiencias')),
  link TEXT CHECK (char_length(link) <= 1000),
  vehicle TEXT CHECK (char_length(vehicle) <= 240),
  photo BYTEA CHECK (octet_length(photo) BETWEEN 4 AND 600000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (body <> '' OR photo IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS community_posts_recent_idx ON public.community_posts (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS community_posts_topic_idx ON public.community_posts (topic, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.community_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 60),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_comments_post_idx ON public.community_comments (post_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.community_reactions (
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('like', 'save')),
  PRIMARY KEY (post_id, kind, user_id)
);

CREATE INDEX IF NOT EXISTS community_reactions_saves_idx ON public.community_reactions (user_id, post_id) WHERE kind = 'save';

COMMIT;
