import { BusinessType } from '../../entities/tenant.entity';

export interface BusinessModulePack {
  dashboard: string;
  allowedRoutePrefixes: readonly string[];
  deniedRoutePrefixes: readonly string[];
}

export const BUSINESS_MODULE_REGISTRY: Record<BusinessType, BusinessModulePack> = {
  [BusinessType.RETAIL]: {
    dashboard: '/dashboard',
    allowedRoutePrefixes: ['/dashboard', '/customers', '/suppliers', '/drivers', '/vehicles', '/items',
      '/sales-invoices', '/purchase-invoices', '/payments', '/transactions', '/expenses', '/reports', '/settings'],
    deniedRoutePrefixes: ['/renters', '/trips', '/maintenance', '/driver-payouts', '/rental-reports'],
  },
  [BusinessType.VEHICLE_RENTAL]: {
    dashboard: '/dashboard',
    allowedRoutePrefixes: ['/dashboard', '/vehicles', '/drivers', '/renters', '/trips', '/payments',
      '/expenses', '/maintenance', '/driver-payouts', '/reports', '/settings'],
    deniedRoutePrefixes: ['/customers', '/suppliers', '/items', '/sales-invoices', '/purchase-invoices', '/transactions'],
  },
};

export function assertBusinessRouteAllowed(businessType: BusinessType, route: string): void {
  const pack = BUSINESS_MODULE_REGISTRY[businessType];
  if (!pack) throw new Error(`Unknown business type: ${businessType}`);
  if (pack.deniedRoutePrefixes.some((prefix) => route === prefix || route.startsWith(`${prefix}/`))) {
    throw new Error(`Route ${route} is not available for ${businessType} businesses.`);
  }
  if (!pack.allowedRoutePrefixes.some((prefix) => route === prefix || route.startsWith(`${prefix}/`))) {
    throw new Error(`Route ${route} is not available for ${businessType} businesses.`);
  }
}
