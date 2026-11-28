-- Vehicle document expiry dates (ITP, RCA insurance, road vignette). Applied 2026-11-28.
BEGIN;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS itp_expiry date;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS rca_expiry date;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS vignette_expiry date;
COMMIT;
