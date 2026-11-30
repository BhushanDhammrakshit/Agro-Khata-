import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantContextService } from '../common/tenant-context/tenant-context.service';
import { BusinessType } from '../entities/tenant.entity';
import { CreateDriverPayoutDto, CreateRentalExpenseDto } from './rental.dto';
import { RentalService } from './rental.service';

describe('RentalService driver payouts', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const driverId = '22222222-2222-4222-8222-222222222222';
  const tripId = '33333333-3333-4333-8333-333333333333';
  const payoutId = '44444444-4444-4444-8444-444444444444';
  let service: RentalService;
  let manager: { query: jest.Mock; getRepository: jest.Mock };
  let matchingTrips: { id: string }[];
  let rentalTrip: {
    id: string;
    vehicle_id: string;
    driver_id: string | null;
  } | null;

  const payoutDto: CreateDriverPayoutDto = {
    driverId,
    tripIds: [tripId],
    periodFrom: '2025-01-01',
    periodTo: '2025-01-31',
    basePay: '0',
    tripAllowances: '0',
    advancesDeducted: '0',
    netPaid: '500',
    paymentDate: '2025-02-01',
    paymentMode: 'cash',
  };

  beforeEach(() => {
    matchingTrips = [{ id: tripId }];
    rentalTrip = {
      id: tripId,
      vehicle_id: '66666666-6666-4666-8666-666666666666',
      driver_id: driverId,
    };
    manager = {
      getRepository: jest.fn().mockReturnValue({
        findOne: jest.fn().mockResolvedValue({
          id: tenantId,
          businessType: BusinessType.VEHICLE_RENTAL,
        }),
      }),
      query: jest.fn((sql: string) => {
        if (sql.includes('SELECT id FROM drivers'))
          return Promise.resolve([{ id: driverId }]);
        if (
          sql.includes(
            'SELECT id, vehicle_id, driver_id, status FROM rental_trips',
          )
        ) {
          return Promise.resolve(rentalTrip ? [rentalTrip] : []);
        }
        if (sql.includes('SELECT id FROM rental_trips'))
          return Promise.resolve(matchingTrips);
        if (sql.includes('INSERT INTO driver_payouts'))
          return Promise.resolve([{ id: payoutId, driver_id: driverId }]);
        if (sql.includes('INSERT INTO rental_expenses'))
          return Promise.resolve([{ id: payoutId, amount: '125' }]);
        return Promise.resolve([]);
      }),
    };
    const tenantContext = {
      getManager: () => manager,
      getTenantIdOrThrow: () => tenantId,
      getUserId: () => '55555555-5555-4555-8555-555555555555',
    } as unknown as TenantContextService;
    const auditLog = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditLogService;
    service = new RentalService(tenantContext, auditLog);
  });

  it('associates selected trips with the payout', async () => {
    await service.createDriverPayout(payoutDto);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO driver_payout_trips'),
      [tenantId, payoutId, [tripId]],
    );
  });

  it('rejects trips that are not assigned to the selected driver in this business', async () => {
    matchingTrips = [];

    await expect(service.createDriverPayout(payoutDto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO driver_payouts'),
      expect.anything(),
    );
  });

  it('associates a trip expense with the trip vehicle and updates its expense total', async () => {
    const expense: CreateRentalExpenseDto = {
      expenseType: 'trip',
      tripId,
      expenseDate: '2025-01-15',
      category: 'Fuel',
      amount: '125',
      paidBy: 'owner',
      paymentMode: 'cash',
    };

    await service.createRentalExpense(expense);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE rental_trips'),
      [tenantId, tripId, '125'],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO rental_expenses'),
      expect.arrayContaining([
        tenantId,
        'trip',
        tripId,
        rentalTrip?.vehicle_id,
        driverId,
      ]),
    );
  });

  it('rejects a trip expense for a trip outside the active business', async () => {
    rentalTrip = null;
    await expect(
      service.createRentalExpense({
        expenseType: 'trip',
        tripId,
        expenseDate: '2025-01-15',
        category: 'Fuel',
        amount: '125',
        paidBy: 'owner',
        paymentMode: 'cash',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO rental_expenses'),
      expect.anything(),
    );
  });
});
