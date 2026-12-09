-- VajaBaki - Migration 026: SaaS plans and trial lifecycle.
-- Existing tenants remain active on Growth; new registrations explicitly start a trial.

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS subscription_plan VARCHAR(20) NOT NULL DEFAULT 'growth',
  ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_tenants_subscription_plan'
  ) THEN
    ALTER TABLE tenants ADD CONSTRAINT ck_tenants_subscription_plan
      CHECK (subscription_plan IN ('starter', 'growth', 'pro'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_tenants_subscription_status'
  ) THEN
    ALTER TABLE tenants ADD CONSTRAINT ck_tenants_subscription_status
      CHECK (subscription_status IN ('trial', 'active', 'past_due', 'cancelled', 'suspended'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_tenants_subscription_status
  ON tenants(subscription_status, trial_ends_at);
