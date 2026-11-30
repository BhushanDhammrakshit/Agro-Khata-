-- VajaBaki - Migration 022: Rental expenses, trip-linked payouts, and trip notes
SET search_path TO public;

ALTER TABLE rental_trips
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS km_driven NUMERIC(12,2);

ALTER TABLE rental_trips
  ALTER COLUMN pickup_location DROP NOT NULL,
  ALTER COLUMN destination DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_driver_payouts_tenant_id ON driver_payouts(tenant_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rental_trips_tenant_id ON rental_trips(tenant_id, id);

CREATE TABLE IF NOT EXISTS rental_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  expense_type TEXT NOT NULL CHECK (expense_type IN ('trip', 'general')),
  trip_id UUID,
  vehicle_id UUID,
  driver_id UUID,
  expense_date DATE NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_by TEXT NOT NULL DEFAULT 'owner' CHECK (paid_by IN ('owner', 'driver', 'renter')),
  payment_mode TEXT NOT NULL,
  bill_photo TEXT,
  litres NUMERIC(12,3),
  rate_per_litre NUMERIC(14,2),
  odometer NUMERIC(12,2),
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_rental_expenses_trip_required CHECK (expense_type <> 'trip' OR trip_id IS NOT NULL),
  CONSTRAINT fk_rental_expenses_trip FOREIGN KEY (tenant_id, trip_id) REFERENCES rental_trips(tenant_id, id),
  CONSTRAINT fk_rental_expenses_vehicle FOREIGN KEY (tenant_id, vehicle_id) REFERENCES vehicles(tenant_id, id),
  CONSTRAINT fk_rental_expenses_driver FOREIGN KEY (tenant_id, driver_id) REFERENCES drivers(tenant_id, id)
);

CREATE INDEX IF NOT EXISTS ix_rental_expenses_tenant_date ON rental_expenses(tenant_id, expense_date);
CREATE INDEX IF NOT EXISTS ix_rental_expenses_tenant_trip ON rental_expenses(tenant_id, trip_id);

CREATE TABLE IF NOT EXISTS driver_payout_trips (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  driver_payout_id UUID NOT NULL,
  trip_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, driver_payout_id, trip_id),
  CONSTRAINT fk_driver_payout_trips_payout
    FOREIGN KEY (tenant_id, driver_payout_id) REFERENCES driver_payouts(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_driver_payout_trips_trip
    FOREIGN KEY (tenant_id, trip_id) REFERENCES rental_trips(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_driver_payout_trips_tenant_trip
  ON driver_payout_trips(tenant_id, trip_id);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['rental_expenses', 'driver_payout_trips'] LOOP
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

DROP TRIGGER IF EXISTS trg_rental_expenses_updated_at ON rental_expenses;
CREATE TRIGGER trg_rental_expenses_updated_at BEFORE UPDATE ON rental_expenses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

RESET search_path;
