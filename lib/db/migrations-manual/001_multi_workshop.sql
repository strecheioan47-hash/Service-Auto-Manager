-- Multi-workshop (tenant) migration. Applied once on 2026-11-28.
-- Every existing row is assigned to workshop 1 (the original Tuscia Motors workshop).
BEGIN;

-- workshop_settings.id becomes auto-numbered (one row per workshop).
INSERT INTO workshop_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
CREATE SEQUENCE IF NOT EXISTS workshop_settings_id_seq OWNED BY workshop_settings.id;
SELECT setval('workshop_settings_id_seq', (SELECT COALESCE(MAX(id), 1) FROM workshop_settings));
ALTER TABLE workshop_settings ALTER COLUMN id SET DEFAULT nextval('workshop_settings_id_seq');

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['customers','bays','technicians','vehicles','service_visits','appointments',
                           'estimates','invoices','parts_inventory','activity_log','team_members']
  LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS workshop_id integer', t);
    EXECUTE format('UPDATE %I SET workshop_id = 1 WHERE workshop_id IS NULL', t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN workshop_id SET NOT NULL', t);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (workshop_id) REFERENCES workshop_settings(id) ON DELETE CASCADE',
                   t, t || '_workshop_id_workshop_settings_id_fk');
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (workshop_id)', t || '_workshop_id_idx', t);
  END LOOP;
END $$;

-- Team: username logins created by the admin (no email needed).
ALTER TABLE team_members ALTER COLUMN email DROP NOT NULL;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE team_members ADD CONSTRAINT team_members_username_unique UNIQUE (username);
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS managed boolean NOT NULL DEFAULT false;

COMMIT;
