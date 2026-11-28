-- Photos attached directly to a vehicle (e.g. condition at drop-off), not to a visit. Applied 2026-11-28.
BEGIN;
CREATE TABLE IF NOT EXISTS vehicle_photos (
  id serial PRIMARY KEY,
  workshop_id integer NOT NULL REFERENCES workshop_settings(id) ON DELETE CASCADE,
  vehicle_id integer NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  data_url text NOT NULL,
  caption text,
  created_at timestamp NOT NULL DEFAULT now()
);
-- names follow drizzle's conventions so `drizzle-kit push` sees no difference
ALTER TABLE vehicle_photos RENAME CONSTRAINT vehicle_photos_workshop_id_fkey TO vehicle_photos_workshop_id_workshop_settings_id_fk;
ALTER TABLE vehicle_photos RENAME CONSTRAINT vehicle_photos_vehicle_id_fkey TO vehicle_photos_vehicle_id_vehicles_id_fk;
CREATE INDEX IF NOT EXISTS vehicle_photos_workshop_id_idx ON vehicle_photos (workshop_id);
CREATE INDEX IF NOT EXISTS vehicle_photos_vehicle_id_idx ON vehicle_photos (vehicle_id);
COMMIT;
