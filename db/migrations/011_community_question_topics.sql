BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.community_posts
  ADD COLUMN IF NOT EXISTS question_topic TEXT CONSTRAINT community_posts_question_topic_check
    CHECK (question_topic IS NULL OR (topic = 'duvidas' AND question_topic IN ('manutencao', 'pecas', 'projetos', 'experiencias')));

CREATE INDEX IF NOT EXISTS community_posts_question_topic_idx
  ON public.community_posts (question_topic, created_at DESC, id DESC) WHERE question_topic IS NOT NULL;

COMMIT;
