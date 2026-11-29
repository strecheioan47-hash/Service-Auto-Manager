-- Tyre section: tyre stock, tyre-shop price list, tyre sheet per vehicle,
-- and the link between a work-order line and the tyre taken from stock. Applied 2026-11-29.
BEGIN;
CREATE TABLE IF NOT EXISTS tires (
  id serial PRIMARY KEY,
  workshop_id integer NOT NULL REFERENCES workshop_settings(id) ON DELETE CASCADE,
  width integer NOT NULL,
  profile integer NOT NULL,
  rim integer NOT NULL,
  load_speed text,
  brand text NOT NULL,
  model text,
  season text NOT NULL DEFAULT 'summer',
  condition text NOT NULL DEFAULT 'new',
  dot text,
  tread_mm numeric(4,1),
  quantity integer NOT NULL DEFAULT 0,
  reorder_threshold integer NOT NULL DEFAULT 4,
  unit_price numeric(10,2) NOT NULL DEFAULT '0'
);
ALTER TABLE tires RENAME CONSTRAINT tires_workshop_id_fkey TO tires_workshop_id_workshop_settings_id_fk;
CREATE INDEX IF NOT EXISTS tires_workshop_id_idx ON tires (workshop_id);

CREATE TABLE IF NOT EXISTS tire_services (
  id serial PRIMARY KEY,
  workshop_id integer NOT NULL REFERENCES workshop_settings(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(10,2) NOT NULL DEFAULT '0',
  sort_order integer NOT NULL DEFAULT 0
);
ALTER TABLE tire_services RENAME CONSTRAINT tire_services_workshop_id_fkey TO tire_services_workshop_id_workshop_settings_id_fk;
CREATE INDEX IF NOT EXISTS tire_services_workshop_id_idx ON tire_services (workshop_id);

CREATE TABLE IF NOT EXISTS vehicle_tire_records (
  id serial PRIMARY KEY,
  workshop_id integer NOT NULL REFERENCES workshop_settings(id) ON DELETE CASCADE,
  vehicle_id integer NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  record_date date NOT NULL,
  mileage integer,
  kind text NOT NULL DEFAULT 'check',
  season text,
  note text,
  wheels jsonb NOT NULL DEFAULT '[]'::jsonb
);
ALTER TABLE vehicle_tire_records RENAME CONSTRAINT vehicle_tire_records_workshop_id_fkey TO vehicle_tire_records_workshop_id_workshop_settings_id_fk;
ALTER TABLE vehicle_tire_records RENAME CONSTRAINT vehicle_tire_records_vehicle_id_fkey TO vehicle_tire_records_vehicle_id_vehicles_id_fk;
CREATE INDEX IF NOT EXISTS vehicle_tire_records_workshop_id_idx ON vehicle_tire_records (workshop_id);
CREATE INDEX IF NOT EXISTS vehicle_tire_records_vehicle_id_idx ON vehicle_tire_records (vehicle_id);

ALTER TABLE service_visit_items ADD COLUMN IF NOT EXISTS tire_id integer;
ALTER TABLE service_visit_items ADD CONSTRAINT service_visit_items_tire_id_tires_id_fk
  FOREIGN KEY (tire_id) REFERENCES tires(id) ON DELETE SET NULL;

-- the default tyre-shop price list is created once per workshop by the API
ALTER TABLE workshop_settings ADD COLUMN IF NOT EXISTS tire_services_seeded boolean NOT NULL DEFAULT false;
COMMIT;
