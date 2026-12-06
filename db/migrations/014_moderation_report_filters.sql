ALTER TABLE mycar_moderation_reports
  ADD COLUMN category text
  CHECK (category IN ('abuse','spam','fraud','privacy','explicit','other'));

CREATE INDEX mycar_reports_by_date ON mycar_moderation_reports (created_at, id);
