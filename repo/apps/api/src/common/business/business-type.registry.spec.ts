import { BusinessType } from '../../entities/tenant.entity';
import { assertBusinessRouteAllowed } from './business-type.registry';

describe('Business type route registry', () => {
  it('allows retail routes for retail businesses', () => {
    expect(() =>
      assertBusinessRouteAllowed(BusinessType.RETAIL, '/sales-invoices'),
    ).not.toThrow();
  });

  it('denies retail-only routes for rental businesses', () => {
    expect(() =>
      assertBusinessRouteAllowed(BusinessType.VEHICLE_RENTAL, '/sales-invoices/abc'),
    ).toThrow(/not available/);
  });

  it('allows rental routes for rental businesses', () => {
    expect(() =>
      assertBusinessRouteAllowed(BusinessType.VEHICLE_RENTAL, '/trips/new'),
    ).not.toThrow();
  });

  it('denies rental-only routes for retail businesses', () => {
    expect(() =>
      assertBusinessRouteAllowed(BusinessType.RETAIL, '/trips/new'),
    ).toThrow(/not available/);
  });
});
