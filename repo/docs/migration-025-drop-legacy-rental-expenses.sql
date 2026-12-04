-- VajaBaki - Migration 025: Remove the legacy rental expense table.
-- Apply only after migration-024, deploying the unified-expense API, and
-- verifying expense row counts, totals, and trip/vehicle links.
BEGIN;
DROP TABLE rental_expenses;
COMMIT;
