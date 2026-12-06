
CREATE TABLE mycar_account_restrictions (
  user_id uuid PRIMARY KEY,
  banned boolean NOT NULL DEFAULT false,
  revoked_before timestamptz,
  suspended_until timestamptz
);

CREATE TABLE mycar_staff (
  user_id uuid PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('owner', 'moderator')),
  setup_hash text,
  setup_expires_at timestamptz,
  CHECK ((setup_hash IS NULL) = (setup_expires_at IS NULL))
);
CREATE UNIQUE INDEX mycar_single_owner ON mycar_staff (role) WHERE role = 'owner';

CREATE TABLE mycar_staff_keys (
  id text PRIMARY KEY,
  user_id uuid UNIQUE NOT NULL REFERENCES mycar_staff ON DELETE CASCADE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL CHECK (counter >= 0),
  transports text[]
);

CREATE TABLE mycar_staff_challenges (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES mycar_staff ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('register', 'authenticate')),
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE mycar_staff_unlocks (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES mycar_staff ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX mycar_staff_challenge_expiry ON mycar_staff_challenges (expires_at);
CREATE INDEX mycar_staff_unlock_expiry ON mycar_staff_unlocks (expires_at);

ALTER TABLE community_posts ADD COLUMN hidden_at timestamptz;
ALTER TABLE community_comments ADD COLUMN hidden_at timestamptz;

CREATE TABLE mycar_moderation_reports (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  reporter_id uuid NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('post','comment')),
  target_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (reporter_id, target_type, target_id)
);
CREATE INDEX mycar_open_reports ON mycar_moderation_reports (created_at, id) WHERE resolved_at IS NULL;

CREATE TABLE mycar_moderation_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id uuid NOT NULL,
  target_user_id uuid,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  action text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  seen_at timestamptz
);
CREATE INDEX mycar_moderation_log_recent ON mycar_moderation_log (created_at DESC, id DESC);
CREATE INDEX mycar_user_moderation_alerts ON mycar_moderation_log (target_user_id, created_at DESC)
  WHERE seen_at IS NULL AND action IN ('warn', 'suspend');

CREATE TABLE mycar_auth_limits (
  bucket text NOT NULL,
  window_at timestamptz NOT NULL,
  attempts int NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (bucket, window_at)
);
CREATE INDEX mycar_auth_limits_expiry ON mycar_auth_limits (window_at);
