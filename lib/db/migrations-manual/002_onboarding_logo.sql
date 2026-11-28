-- Onboarding wizard + workshop logo. Applied 2026-11-28.
BEGIN;
ALTER TABLE workshop_settings ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;
ALTER TABLE workshop_settings ADD COLUMN IF NOT EXISTS logo_data_url text;
-- Workshops that existed before the wizard are already set up.
UPDATE workshop_settings SET onboarding_completed = true;
-- Romania's standard VAT rate is 21% since 1 Aug 2025; only affects NEW workshops.
ALTER TABLE workshop_settings ALTER COLUMN vat_rate SET DEFAULT 21;
COMMIT;
