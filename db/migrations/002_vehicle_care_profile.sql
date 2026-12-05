ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS engine TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fuel TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS oil_viscosity TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS oil_spec TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS oil_capacity_l NUMERIC(4,2),
  ADD COLUMN IF NOT EXISTS oil_change_km INTEGER,
  ADD COLUMN IF NOT EXISTS oil_change_months INTEGER,
  ADD COLUMN IF NOT EXISTS last_oil_change_date DATE,
  ADD COLUMN IF NOT EXISTS last_oil_change_mileage INTEGER,
  ADD COLUMN IF NOT EXISTS notification_days_before INTEGER NOT NULL DEFAULT 7;

ALTER TABLE vehicles
  DROP CONSTRAINT IF EXISTS vehicles_notification_days_range,
  ADD CONSTRAINT vehicles_notification_days_range
    CHECK (notification_days_before BETWEEN 1 AND 90);

ALTER TABLE vehicles
  DROP CONSTRAINT IF EXISTS vehicles_oil_intervals_positive,
  ADD CONSTRAINT vehicles_oil_intervals_positive
    CHECK (
      (oil_change_km IS NULL OR oil_change_km > 0)
      AND (oil_change_months IS NULL OR oil_change_months > 0)
      AND (last_oil_change_mileage IS NULL OR last_oil_change_mileage >= 0)
      AND (oil_capacity_l IS NULL OR oil_capacity_l > 0)
    );
