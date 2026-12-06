CREATE TABLE mycar_privacy_controller (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 3 AND 200),
  email text NOT NULL CHECK (char_length(email) <= 254 AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  cnpj text,
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mycar_legal_receipts (
  user_id uuid NOT NULL,
  terms_version text NOT NULL,
  notice_version text NOT NULL,
  accepted_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source IN ('signup', 'account')),
  PRIMARY KEY (user_id,terms_version,notice_version)
);

CREATE TABLE mycar_privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('access','correct','portable','delete','restrict','sharing','oppose','consent','review','other')),
  detail text NOT NULL DEFAULT '' CHECK (char_length(detail)<=1200),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed')),
  response text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status='completed')=(response IS NOT NULL))
);
CREATE INDEX mycar_privacy_requests_user ON mycar_privacy_requests (user_id, created_at DESC);
CREATE INDEX mycar_privacy_requests_queue ON mycar_privacy_requests (status, created_at, id);
CREATE UNIQUE INDEX mycar_privacy_request_open_per_kind ON mycar_privacy_requests (user_id,kind)
  WHERE status IN ('pending','in_progress');

CREATE TABLE mycar_privacy_request_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES mycar_privacy_requests ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress','completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
