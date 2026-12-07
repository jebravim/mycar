BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.mycar_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 90)
);

CREATE TABLE IF NOT EXISTS public.mycar_project_updates (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.mycar_projects(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) <= 1000),
  photo bytea CHECK (octet_length(photo) BETWEEN 4 AND 600000),
  part_name text,
  service_title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (btrim(body) <> '' OR photo IS NOT NULL OR part_name IS NOT NULL OR service_title IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS mycar_project_updates_recent_idx ON public.mycar_project_updates(project_id, created_at DESC, id DESC);

ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.mycar_projects(id) ON DELETE SET NULL;
ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS project_update_id uuid REFERENCES public.mycar_project_updates(id) ON DELETE CASCADE;
ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS project_title text;
CREATE INDEX IF NOT EXISTS community_posts_project_idx ON public.community_posts(project_id, created_at DESC, id DESC)
  WHERE project_id IS NOT NULL AND hidden_at IS NULL;

CREATE TABLE IF NOT EXISTS public.community_project_follows (
  user_id text NOT NULL,
  project_id uuid NOT NULL REFERENCES public.mycar_projects(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, project_id)
);

CREATE OR REPLACE FUNCTION public.mycar_model_key(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(translate(lower(normalize(value, NFC)),
    'áàâãäéèêëíìîïóòôõöúùûüçñýÿ', 'aaaaaeeeeiiiiooooouuuucnyy'), '[^a-z0-9]+', ' ', 'g'));
$$;

CREATE TABLE IF NOT EXISTS public.community_model_follows (
  user_id text NOT NULL,
  model_key text NOT NULL CHECK (char_length(model_key) BETWEEN 2 AND 110),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 2 AND 110),
  PRIMARY KEY (user_id, model_key)
);

CREATE TABLE IF NOT EXISTS public.community_post_dismissals (
  user_id text NOT NULL,
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE INDEX IF NOT EXISTS community_reactions_taste_idx ON public.community_reactions(user_id,post_id);
CREATE INDEX IF NOT EXISTS community_comments_resolved_idx ON public.community_posts(created_at DESC,id DESC)
  WHERE accepted_comment_id IS NOT NULL AND hidden_at IS NULL;

COMMIT;
