import { SubscriptionPlan } from '../entities/tenant.entity';

export interface PlanDefinition {
  name: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  maxUsers: number;
  monthlyInvoiceLimit: number | null;
  maxVehicles: number | null;
  support: string;
}

export const PLAN_CATALOG: Record<SubscriptionPlan, PlanDefinition> = {
  [SubscriptionPlan.STARTER]: {
    name: 'Starter',
    monthlyPriceInr: 699,
    annualPriceInr: 6990,
    maxUsers: 1,
    monthlyInvoiceLimit: 100,
    maxVehicles: 10,
    support: 'Email support',
  },
  [SubscriptionPlan.GROWTH]: {
    name: 'Growth',
    monthlyPriceInr: 1499,
    annualPriceInr: 14990,
    maxUsers: 5,
    monthlyInvoiceLimit: null,
    maxVehicles: null,
    support: 'Priority email and WhatsApp support',
  },
  [SubscriptionPlan.PRO]: {
    name: 'Pro',
    monthlyPriceInr: 2999,
    annualPriceInr: 29990,
    maxUsers: 10,
    monthlyInvoiceLimit: null,
    maxVehicles: null,
    support: 'Priority support and guided onboarding',
  },
};

export const TRIAL_DURATION_DAYS = 30;
