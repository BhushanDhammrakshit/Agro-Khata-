-- VajaBaki - Migration 019: Business type foundation
-- Existing businesses default to retail; the default and reversible WHERE
-- clause ensure this migration does not change which module owns existing data.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'business_type'
  ) THEN
    CREATE TYPE business_type AS ENUM ('retail', 'vehicle_rental');
  END IF;
END $$;

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS business_type business_type NOT NULL DEFAULT 'retail',
  ADD COLUMN IF NOT EXISTS rental_invoice_prefix TEXT,
  ADD COLUMN IF NOT EXISTS next_rental_invoice_seq BIGINT NOT NULL DEFAULT 1;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS last_active_tenant_id UUID REFERENCES tenants(id);

UPDATE tenants
SET business_type = 'retail'
WHERE business_type IS NULL;

CREATE TABLE IF NOT EXISTS rental_settings (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  default_pricing_unit TEXT NOT NULL DEFAULT 'per_day'
    CHECK (default_pricing_unit IN ('per_day', 'per_km', 'per_hour', 'fixed_package')),
  gst_enabled BOOLEAN NOT NULL DEFAULT false,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  reminder_lead_days SMALLINT NOT NULL DEFAULT 30,
  invoice_terms TEXT,
  expense_categories JSONB NOT NULL DEFAULT '["fuel","toll","parking","driver_batta","food_stay","fine","other","emi","insurance","road_tax","office"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_rental_settings_updated_at'
      AND tgrelid = 'rental_settings'::regclass
  ) THEN
    CREATE TRIGGER trg_rental_settings_updated_at
      BEFORE UPDATE ON rental_settings
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

ALTER TABLE rental_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON rental_settings;
CREATE POLICY tenant_isolation ON rental_settings
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

CREATE INDEX IF NOT EXISTS ix_users_last_active_tenant
  ON users(last_active_tenant_id);

-- Rollback (run manually if reversion is required):
-- UPDATE tenants SET business_type = 'retail';
-- DROP TABLE IF EXISTS rental_settings;
-- ALTER TABLE users DROP COLUMN IF EXISTS last_active_tenant_id;
-- ALTER TABLE tenants DROP COLUMN IF EXISTS next_rental_invoice_seq,
--                    DROP COLUMN IF EXISTS rental_invoice_prefix,
--                    DROP COLUMN IF EXISTS business_type;
-- DROP TYPE IF EXISTS business_type;
