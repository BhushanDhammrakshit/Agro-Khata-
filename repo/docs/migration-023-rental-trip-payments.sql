-- VajaBaki - Migration 023: Record payments received for rental trips
SET search_path TO public;

CREATE TABLE IF NOT EXISTS rental_trip_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other')),
  reference_no TEXT,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_rental_trip_payments_tenant_trip
    FOREIGN KEY (tenant_id, trip_id) REFERENCES rental_trips(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_rental_trip_payments_tenant_trip_date
  ON rental_trip_payments(tenant_id, trip_id, payment_date DESC, created_at DESC);

ALTER TABLE rental_trip_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental_trip_payments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON rental_trip_payments;
CREATE POLICY tenant_isolation ON rental_trip_payments
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

RESET search_path;
