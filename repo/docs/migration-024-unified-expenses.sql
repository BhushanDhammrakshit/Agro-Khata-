-- VajaBaki - Migration 024: Consolidate rental expenses into expenses.
-- Run with the API stopped, deploy the matching API, verify the copied rows,
-- then run migration-025 to remove the retained legacy table.
SET search_path TO public;

BEGIN;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS trip_id UUID,
  ADD COLUMN IF NOT EXISTS paid_by TEXT NOT NULL DEFAULT 'owner',
  ADD COLUMN IF NOT EXISTS legacy_expense_type TEXT,
  ADD COLUMN IF NOT EXISTS driver_id UUID,
  ADD COLUMN IF NOT EXISTS bill_photo TEXT,
  ADD COLUMN IF NOT EXISTS litres NUMERIC(12,3),
  ADD COLUMN IF NOT EXISTS rate_per_litre NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS odometer NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE expenses
  ALTER COLUMN payment_mode DROP DEFAULT,
  ALTER COLUMN payment_mode TYPE TEXT USING payment_mode::text,
  ALTER COLUMN payment_mode SET DEFAULT 'cash';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM expenses e
    JOIN rental_expenses r ON r.id=e.id
  ) THEN
    RAISE EXCEPTION 'Cannot consolidate expenses: generic and rental expense IDs overlap.';
  END IF;
END $$;

INSERT INTO expenses
  (id, tenant_id, category, description, amount, expense_date, payment_mode,
   vehicle_id, created_by, created_at, trip_id, paid_by, driver_id, bill_photo,
   litres, rate_per_litre, odometer, notes, updated_at, legacy_expense_type)
SELECT id, tenant_id, category, NULL, amount, expense_date, payment_mode,
       vehicle_id, created_by, created_at, trip_id, paid_by, driver_id, bill_photo,
       litres, rate_per_litre, odometer, notes, updated_at, expense_type
FROM rental_expenses;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM rental_expenses r
    LEFT JOIN expenses e ON e.id=r.id AND e.tenant_id=r.tenant_id
    WHERE e.id IS NULL
       OR e.category IS DISTINCT FROM r.category
       OR e.amount IS DISTINCT FROM r.amount
       OR e.expense_date IS DISTINCT FROM r.expense_date
       OR e.payment_mode IS DISTINCT FROM r.payment_mode
       OR e.trip_id IS DISTINCT FROM r.trip_id
       OR e.vehicle_id IS DISTINCT FROM r.vehicle_id
       OR e.paid_by IS DISTINCT FROM r.paid_by
       OR e.legacy_expense_type IS DISTINCT FROM r.expense_type
       OR e.driver_id IS DISTINCT FROM r.driver_id
       OR e.bill_photo IS DISTINCT FROM r.bill_photo
       OR e.litres IS DISTINCT FROM r.litres
       OR e.rate_per_litre IS DISTINCT FROM r.rate_per_litre
       OR e.odometer IS DISTINCT FROM r.odometer
       OR e.notes IS DISTINCT FROM r.notes
  ) THEN
    RAISE EXCEPTION 'Expense migration validation failed; source data was not removed.';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_expenses_tenant_trip
  ON expenses(tenant_id, trip_id);
CREATE INDEX IF NOT EXISTS ix_expenses_tenant_vehicle
  ON expenses(tenant_id, vehicle_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_expenses_paid_by') THEN
    ALTER TABLE expenses ADD CONSTRAINT ck_expenses_paid_by
      CHECK (paid_by IN ('owner', 'driver', 'renter'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_expenses_trip') THEN
    ALTER TABLE expenses ADD CONSTRAINT fk_expenses_trip
      FOREIGN KEY (tenant_id, trip_id) REFERENCES rental_trips(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_expenses_vehicle_tenant') THEN
    ALTER TABLE expenses ADD CONSTRAINT fk_expenses_vehicle_tenant
      FOREIGN KEY (tenant_id, vehicle_id) REFERENCES vehicles(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_expenses_driver') THEN
    ALTER TABLE expenses ADD CONSTRAINT fk_expenses_driver
      FOREIGN KEY (tenant_id, driver_id) REFERENCES drivers(tenant_id, id);
  END IF;
END $$;

COMMIT;
RESET search_path;
