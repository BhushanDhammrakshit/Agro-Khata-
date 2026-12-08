-- VajaBaki - Migration 020: Rental operations
-- Uploaded vehicle documents have no expiry column and are not auto-deleted.
-- Ensure shared vehicle/driver tables exist first; some installations apply
-- rental migrations before the older standalone vehicle/driver migrations.
SET search_path TO public;

CREATE TABLE IF NOT EXISTS drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  licence_no TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_drivers_tenant ON drivers(tenant_id);
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON drivers;
CREATE POLICY tenant_isolation ON drivers
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
DROP TRIGGER IF EXISTS trg_drivers_updated_at ON drivers;
CREATE TRIGGER trg_drivers_updated_at BEFORE UPDATE ON drivers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vehicle_no TEXT NOT NULL,
  name TEXT,
  load_capacity TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_vehicles_tenant ON vehicles(tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicles_tenant_no ON vehicles(tenant_id, vehicle_no);
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON vehicles;
CREATE POLICY tenant_isolation ON vehicles
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
DROP TRIGGER IF EXISTS trg_vehicles_updated_at ON vehicles;
CREATE TRIGGER trg_vehicles_updated_at BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS rental_status TEXT NOT NULL DEFAULT 'available'
    CHECK (rental_status IN ('available', 'on_trip', 'maintenance', 'inactive'));

CREATE TABLE IF NOT EXISTS renters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  alternate_phone TEXT,
  address TEXT,
  renter_type TEXT NOT NULL DEFAULT 'individual' CHECK (renter_type IN ('individual', 'company')),
  gstin TEXT,
  id_proof_type TEXT,
  id_proof_number TEXT,
  id_proof_file TEXT,
  notes TEXT,
  do_not_rent BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_renters_tenant_name_phone UNIQUE (tenant_id, name, phone)
);
CREATE INDEX IF NOT EXISTS ix_renters_tenant ON renters(tenant_id);
CREATE TABLE IF NOT EXISTS rental_trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trip_no TEXT NOT NULL,
  renter_id UUID NOT NULL REFERENCES renters(id),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id),
  driver_id UUID REFERENCES drivers(id),
  self_drive BOOLEAN NOT NULL DEFAULT false,
  pickup_location TEXT NOT NULL,
  destination TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  expected_end_at TIMESTAMPTZ NOT NULL,
  actual_end_at TIMESTAMPTZ,
  pricing_type TEXT NOT NULL CHECK (pricing_type IN ('per_day', 'per_km', 'per_hour', 'fixed_package')),
  rate NUMERIC(14,2) NOT NULL CHECK (rate >= 0),
  included_km NUMERIC(12,2),
  extra_km_rate NUMERIC(14,2),
  extra_hour_rate NUMERIC(14,2),
  discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  security_deposit NUMERIC(14,2) NOT NULL DEFAULT 0,
  advance_received NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode TEXT,
  start_odometer NUMERIC(12,2),
  end_odometer NUMERIC(12,2),
  starting_fuel_level TEXT,
  ending_fuel_level TEXT,
  start_condition_notes TEXT,
  end_condition_notes TEXT,
  start_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  end_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  extra_charges NUMERIC(14,2) NOT NULL DEFAULT 0,
  damage_charges NUMERIC(14,2) NOT NULL DEFAULT 0,
  deposit_refunded NUMERIC(14,2) NOT NULL DEFAULT 0,
  final_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_received NUMERIC(14,2) NOT NULL DEFAULT 0,
  balance_due NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_expenses NUMERIC(14,2) NOT NULL DEFAULT 0,
  net_profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'ongoing', 'completed', 'cancelled')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_rental_trips_tenant_trip_no UNIQUE (tenant_id, trip_no),
  CONSTRAINT ck_rental_trips_dates CHECK (expected_end_at > starts_at),
  CONSTRAINT ck_rental_trips_odometer CHECK (end_odometer IS NULL OR start_odometer IS NULL OR end_odometer >= start_odometer)
);
CREATE INDEX IF NOT EXISTS ix_rental_trips_tenant_status ON rental_trips(tenant_id, status);
CREATE INDEX IF NOT EXISTS ix_rental_trips_vehicle_dates ON rental_trips(tenant_id, vehicle_id, starts_at, expected_end_at);
CREATE INDEX IF NOT EXISTS ix_rental_trips_driver_dates ON rental_trips(tenant_id, driver_id, starts_at, expected_end_at);

CREATE TABLE IF NOT EXISTS rental_maintenance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id),
  maintenance_type TEXT NOT NULL CHECK (maintenance_type IN ('service', 'repair', 'tyres', 'battery', 'other')),
  maintenance_date DATE NOT NULL,
  odometer NUMERIC(12,2),
  garage_vendor TEXT,
  cost NUMERIC(14,2) NOT NULL CHECK (cost >= 0),
  description TEXT,
  bill_photo TEXT,
  next_service_date DATE,
  next_service_km NUMERIC(12,2),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('in_progress', 'completed')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_rental_maintenance_tenant_vehicle ON rental_maintenance(tenant_id, vehicle_id, maintenance_date);

CREATE TABLE IF NOT EXISTS driver_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id),
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  base_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  trip_allowances NUMERIC(14,2) NOT NULL DEFAULT 0,
  advances_deducted NUMERIC(14,2) NOT NULL DEFAULT 0,
  net_paid NUMERIC(14,2) NOT NULL CHECK (net_paid >= 0),
  payment_date DATE NOT NULL,
  payment_mode TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_driver_payouts_period CHECK (period_to >= period_from)
);
CREATE INDEX IF NOT EXISTS ix_driver_payouts_tenant_driver ON driver_payouts(tenant_id, driver_id, payment_date);

CREATE TABLE IF NOT EXISTS vehicle_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id),
  document_type TEXT NOT NULL,
  document_number TEXT,
  file_name TEXT,
  file_url TEXT NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_vehicle_documents_tenant_vehicle ON vehicle_documents(tenant_id, vehicle_id);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['renters', 'rental_trips', 'rental_maintenance', 'driver_payouts', 'vehicle_documents'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting(''app.tenant_id'', true)::uuid) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true)::uuid)',
      t
    );
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I(tenant_id)', 'ix_' || t || '_tenant', t);
  END LOOP;
END $$;

RESET search_path;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['renters', 'rental_trips', 'rental_maintenance', 'driver_payouts'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', 'trg_' || t || '_updated_at', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      'trg_' || t || '_updated_at', t
    );
  END LOOP;
END $$;
