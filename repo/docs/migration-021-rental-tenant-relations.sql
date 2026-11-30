-- VajaBaki - Migration 021: Enforce same-tenant rental relationships
SET search_path TO public;

CREATE UNIQUE INDEX IF NOT EXISTS uq_renters_tenant_id
  ON renters(tenant_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicles_tenant_id
  ON vehicles(tenant_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_drivers_tenant_id
  ON drivers(tenant_id, id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_rental_trips_tenant_renter') THEN
    ALTER TABLE rental_trips ADD CONSTRAINT fk_rental_trips_tenant_renter
      FOREIGN KEY (tenant_id, renter_id) REFERENCES renters(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_rental_trips_tenant_vehicle') THEN
    ALTER TABLE rental_trips ADD CONSTRAINT fk_rental_trips_tenant_vehicle
      FOREIGN KEY (tenant_id, vehicle_id) REFERENCES vehicles(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_rental_trips_tenant_driver') THEN
    ALTER TABLE rental_trips ADD CONSTRAINT fk_rental_trips_tenant_driver
      FOREIGN KEY (tenant_id, driver_id) REFERENCES drivers(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_rental_maintenance_tenant_vehicle') THEN
    ALTER TABLE rental_maintenance ADD CONSTRAINT fk_rental_maintenance_tenant_vehicle
      FOREIGN KEY (tenant_id, vehicle_id) REFERENCES vehicles(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_driver_payouts_tenant_driver') THEN
    ALTER TABLE driver_payouts ADD CONSTRAINT fk_driver_payouts_tenant_driver
      FOREIGN KEY (tenant_id, driver_id) REFERENCES drivers(tenant_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_vehicle_documents_tenant_vehicle') THEN
    ALTER TABLE vehicle_documents ADD CONSTRAINT fk_vehicle_documents_tenant_vehicle
      FOREIGN KEY (tenant_id, vehicle_id) REFERENCES vehicles(tenant_id, id);
  END IF;
END $$;

RESET search_path;
