import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantContextService } from '../common/tenant-context/tenant-context.service';
import { BusinessType } from '../entities/tenant.entity';
import {
  CreateDriverPayoutDto,
  CreateRentalExpenseDto,
  CreateRentalTripPaymentDto,
  UpdateRentalTripDto,
} from './rental.dto';
import { RentalService } from './rental.service';

describe('RentalService rental operations', () => {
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
        if (sql.includes('SELECT id FROM vehicles'))
          return Promise.resolve([{ id: rentalTrip?.vehicle_id }]);
        if (
          sql.includes('SELECT id, driver_id FROM rental_trips')
        ) {
          return Promise.resolve(rentalTrip ? [rentalTrip] : []);
        }
        if (sql.includes('SELECT id FROM rental_trips'))
          return Promise.resolve(matchingTrips);
        if (sql.includes('INSERT INTO driver_payouts'))
          return Promise.resolve([{ id: payoutId, driver_id: driverId }]);
        if (sql.includes('INSERT INTO expenses'))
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

  describe('trip editing', () => {
    const tenantId = '11111111-1111-4111-8111-111111111111';
    const tripId = '33333333-3333-4333-8333-333333333333';
    const renterId = '77777777-7777-4777-8777-777777777777';
    const vehicleId = '66666666-6666-4666-8666-666666666666';
    const driverId = '22222222-2222-4222-8222-222222222222';
    const trip = {
      id: tripId,
      status: 'booked',
      renter_id: renterId,
      vehicle_id: vehicleId,
      driver_id: driverId,
      self_drive: false,
      pickup_location: null,
      destination: null,
      starts_at: '2025-01-15T10:00:00.000Z',
      expected_end_at: '2025-01-16T10:00:00.000Z',
      pricing_type: 'per_day',
      rate: '1000',
      included_km: null,
      extra_km_rate: null,
      extra_hour_rate: null,
      discount: '0',
      security_deposit: '0',
      advance_received: '0',
      total_received: '0',
      payment_mode: null,
      starting_fuel_level: null,
      start_condition_notes: null,
      notes: null,
    };
    let service: RentalService;
    let query: jest.Mock;
    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };

    beforeEach(() => {
      auditLog.record.mockClear();
      query = jest.fn(async (sql: string) => {
        if (sql.includes('SELECT * FROM rental_trips'))
          return [trip];
        if (
          sql.includes('SELECT * FROM renters') ||
          sql.includes('SELECT id FROM vehicles') ||
          sql.includes('SELECT id FROM drivers')
        ) {
          return [{ id: renterId }];
        }
        if (sql.includes('SELECT rental_status FROM vehicles'))
          return [{ rental_status: 'available' }];
        if (sql.includes('id<>$2')) return [];
        if (sql.includes('UPDATE rental_trips SET renter_id'))
          return [{ ...trip, rate: '1500' }];
        return [];
      });
      const manager = {
        query,
        getRepository: jest.fn().mockReturnValue({
          findOne: jest.fn().mockResolvedValue({
            id: tenantId,
            businessType: BusinessType.VEHICLE_RENTAL,
          }),
        }),
      };
      const tenantContext = {
        getManager: () => manager,
        getTenantIdOrThrow: () => tenantId,
        getUserId: () => '55555555-5555-4555-8555-555555555555',
      } as unknown as TenantContextService;
      service = new RentalService(
        tenantContext,
        auditLog as unknown as AuditLogService,
      );
    });

    it('updates active trip details and records the change', async () => {
      const dto: UpdateRentalTripDto = { notes: 'Updated trip' };

      await service.updateTrip(tripId, dto);

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE rental_trips SET renter_id'),
        expect.arrayContaining([tenantId, tripId, renterId, vehicleId, driverId]),
      );
      expect(auditLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'rental_trip.updated',
          entityId: tripId,
        }),
      );
    });

    it('allows editing a completed trip', async () => {
      query.mockImplementation(async (sql: string) => {
        if (sql.includes('SELECT * FROM rental_trips'))
          return [{ ...trip, status: 'completed', final_amount: '1000', total_expenses: '0' }];
        if (
          sql.includes(
            'SELECT * FROM renters',
          ) ||
          sql.includes('SELECT id FROM vehicles') ||
          sql.includes('SELECT id FROM drivers')
        ) {
          return [{ id: renterId }];
        }
        if (sql.includes('SELECT rental_status FROM vehicles'))
          return [{ rental_status: 'available' }];
        if (sql.includes('id<>$2')) return [];
        if (sql.includes('UPDATE rental_trips SET renter_id'))
          return [{ ...trip, status: 'completed' }];
        return [];
      });

      await service.updateTrip(tripId, { notes: 'Updated trip' });

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE rental_trips SET renter_id'),
        expect.any(Array),
      );
    });

    it('does not allow editing a cancelled trip', async () => {
      query.mockImplementation(async (sql: string) => {
        if (sql.includes('SELECT * FROM rental_trips'))
          return [{ ...trip, status: 'cancelled' }];
        return [];
      });

      await expect(
        service.updateTrip(tripId, { notes: 'Updated trip' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(query).toHaveBeenCalledTimes(1);
    });
  });

  it('associates selected trips with the payout', async () => {
    await service.createDriverPayout(payoutDto);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO driver_payout_trips'),
      [tenantId, payoutId, [tripId]],
    );
  });

  it('updates maintenance records and reconciles vehicle status', async () => {
    const vehicleId = '66666666-6666-4666-8666-666666666666';
    manager.query.mockImplementation((sql: string) => {
      if (sql.includes('SELECT * FROM rental_maintenance'))
        return Promise.resolve([
          { id: payoutId, vehicle_id: vehicleId, status: 'completed' },
        ]);
      if (sql.includes('SELECT id FROM vehicles')) {
        return Promise.resolve([{ id: vehicleId }]);
      }
      if (sql.includes('UPDATE rental_maintenance SET')) {
        return Promise.resolve([{ id: payoutId }]);
      }
      return Promise.resolve([]);
    });

    await service.updateMaintenance(payoutId, {
      vehicleId,
      maintenanceType: 'service',
      maintenanceDate: '2025-01-15',
      cost: '250',
      status: 'completed',
    });

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE vehicles SET rental_status=CASE'),
      [tenantId, vehicleId],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE rental_maintenance SET'),
      expect.any(Array),
    );
  });

  it('updates rental expenses and recalculates linked trip totals', async () => {
    const dto: CreateRentalExpenseDto = {
      expenseDate: '2025-01-15',
      category: 'Fuel',
      amount: '150',
      paidBy: 'owner',
      paymentMode: 'cash',
    };
    manager.query.mockImplementation((sql: string) => {
      if (sql.includes('SELECT * FROM expenses'))
        return Promise.resolve([{ id: payoutId, trip_id: tripId }]);
      if (sql.includes('UPDATE expenses SET'))
        return Promise.resolve([{ id: payoutId, trip_id: null }]);
      return Promise.resolve([]);
    });

    await service.updateRentalExpense(payoutId, dto);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE rental_trips SET'),
      [tenantId, tripId],
    );
  });

  it('replaces trip associations when updating a driver payout', async () => {
    manager.query.mockImplementation((sql: string) => {
      if (sql.includes('SELECT * FROM driver_payouts'))
        return Promise.resolve([{ id: payoutId, driver_id: driverId }]);
      if (sql.includes('SELECT id FROM drivers')) {
        return Promise.resolve([{ id: driverId }]);
      }
      if (sql.includes('SELECT id FROM rental_trips')) {
        return Promise.resolve([{ id: tripId }]);
      }
      if (sql.includes('UPDATE driver_payouts SET')) {
        return Promise.resolve([{ id: payoutId }]);
      }
      return Promise.resolve([]);
    });

    await service.updateDriverPayout(payoutId, payoutDto);

    expect(manager.query).toHaveBeenCalledWith(
      'DELETE FROM driver_payout_trips WHERE tenant_id=$1 AND driver_payout_id=$2',
      [tenantId, payoutId],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO driver_payout_trips'),
      [tenantId, payoutId, [tripId]],
    );
  });

  it('updates trip status with exactly the SQL bind parameters', async () => {
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT * FROM rental_trips WHERE tenant_id=$1')) {
        return [{
          id: tripId,
          status: 'booked',
          starts_at: '2025-01-15T10:00:00.000Z',
          vehicle_id: '66666666-6666-4666-8666-666666666666',
        }];
      }
      if (sql.includes('UPDATE rental_trips SET status=$3')) return [{ id: tripId }];
      return [];
    });

    await service.updateTripStatus(tripId, { status: 'ongoing' });

    const statusUpdate = manager.query.mock.calls.find(([sql]) =>
      sql.includes('UPDATE rental_trips SET status=$3'),
    );
    expect(statusUpdate[1]).toHaveLength(10);
  });

  it('deletes a completed trip when it has no linked financial records', async () => {
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT * FROM rental_trips WHERE tenant_id=$1'))
        return [{ id: tripId, status: 'completed' }];
      if (sql.includes('AS has_expenses')) return [{ has_expenses: false, has_payouts: false }];
      return [];
    });

    await expect(service.deleteTrip(tripId)).resolves.toEqual({ id: tripId });
    expect(manager.query).toHaveBeenCalledWith(
      'DELETE FROM rental_trips WHERE tenant_id=$1 AND id=$2',
      [tenantId, tripId],
    );
  });

  it('prevents deleting trips with linked expenses or payouts', async () => {
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT * FROM rental_trips WHERE tenant_id=$1'))
        return [{ id: tripId, status: 'completed' }];
      if (sql.includes('AS has_expenses'))
        return [{ has_expenses: true, has_payouts: false, has_payments: false }];
      return [];
    });

    await expect(service.deleteTrip(tripId)).rejects.toBeInstanceOf(ConflictException);
    expect(manager.query).not.toHaveBeenCalledWith(
      'DELETE FROM rental_trips WHERE tenant_id=$1 AND id=$2',
      [tenantId, tripId],
    );
  });

  it('prevents deleting trips with renter payment history', async () => {
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT * FROM rental_trips WHERE tenant_id=$1'))
        return [{ id: tripId, status: 'completed' }];
      if (sql.includes('AS has_expenses'))
        return [{ has_expenses: false, has_payouts: false, has_payments: true }];
      return [];
    });

    await expect(service.deleteTrip(tripId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(manager.query).not.toHaveBeenCalledWith(
      'DELETE FROM rental_trips WHERE tenant_id=$1 AND id=$2',
      [tenantId, tripId],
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

  it('preserves optional trip and vehicle links when creating a linked expense', async () => {
    const vehicleId = rentalTrip?.vehicle_id;
    const expense: CreateRentalExpenseDto = {
      tripId,
      vehicleId,
      expenseDate: '2025-01-15',
      category: 'Fuel',
      amount: '125',
      paidBy: 'owner',
      paymentMode: 'cash',
    };

    await service.createRentalExpense(expense);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE rental_trips'),
      [tenantId, tripId],
    );
    expect(manager.query.mock.calls.some(([sql]) =>
      sql.includes('UPDATE rental_trips') && sql.includes("paid_by='owner'"),
    )).toBe(true);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO expenses'),
      expect.arrayContaining([tenantId, 'Fuel', '125', tripId, 'owner', driverId]),
    );
  });

  it('allows a trip-only expense without forcing a vehicle link', async () => {
    await service.createRentalExpense({
      tripId,
      expenseDate: '2025-01-15',
      category: 'Parking',
      amount: '30',
      paidBy: 'driver',
      paymentMode: 'cash',
    });

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO expenses'),
      expect.arrayContaining([
        tenantId,
        'Parking',
        '30',
        'cash',
        null,
        expect.any(String),
        tripId,
        'driver',
        driverId,
      ]),
    );
  });

  it('allows an expense with neither optional link', async () => {
    await service.createRentalExpense({
      expenseDate: '2025-01-15',
      category: 'Office',
      amount: '20',
      paidBy: 'owner',
      paymentMode: 'cash',
    });

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO expenses'),
      expect.arrayContaining([
        tenantId,
        'Office',
        '20',
        '2025-01-15',
        'cash',
        null,
        expect.any(String),
        null,
        'owner',
        null,
      ]),
    );
  });

  it('rejects a trip expense for a trip outside the active business', async () => {
    rentalTrip = null;
    await expect(
      service.createRentalExpense({
        tripId,
        expenseDate: '2025-01-15',
        category: 'Fuel',
        amount: '125',
        paidBy: 'owner',
        paymentMode: 'cash',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO expenses'),
      expect.anything(),
    );
  });

  it('records renter payments and updates the trip payment totals', async () => {
    const paymentId = '88888888-8888-4888-8888-888888888888';
    const paymentDto: CreateRentalTripPaymentDto = {
      amount: '250.00',
      paymentDate: '2025-02-01',
      paymentMode: 'upi',
      referenceNo: 'UPI-123',
    };
    const payment = { id: paymentId, trip_id: tripId, amount: '250.00' };
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id FROM rental_trips WHERE tenant_id=$1 AND id=$2'))
        return [{ id: tripId }];
      if (sql.includes('INSERT INTO rental_trip_payments')) return [payment];
      if (sql.includes('UPDATE rental_trips SET')) return [{ id: tripId }];
      return [];
    });

    await expect(service.createTripPayment(tripId, paymentDto)).resolves.toEqual(
      payment,
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO rental_trip_payments'),
      expect.arrayContaining([tenantId, tripId, '250.00', '2025-02-01', 'upi']),
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE rental_trips SET'),
      [tenantId, tripId, '250.00'],
    );
  });

  it('rejects payments larger than the remaining trip balance', async () => {
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id FROM rental_trips WHERE tenant_id=$1 AND id=$2'))
        return [{ id: tripId }];
      if (sql.includes('INSERT INTO rental_trip_payments'))
        return [{ id: payoutId, trip_id: tripId, amount: '250.00' }];
      if (sql.includes('UPDATE rental_trips SET')) return [];
      return [];
    });

    await expect(
      service.createTripPayment(tripId, {
        amount: '250.00',
        paymentDate: '2025-02-01',
        paymentMode: 'upi',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates completed trip records as fully paid with payment history', async () => {
    const renterId = '77777777-7777-4777-8777-777777777777';
    const vehicleId = '66666666-6666-4666-8666-666666666666';
    const paymentId = '88888888-8888-4888-8888-888888888888';
    const trip = {
      id: tripId,
      status: 'completed',
      final_amount: '1000',
      total_received: '1000',
      balance_due: '0',
      net_profit: '1000',
    };
    const payment = { id: paymentId, trip_id: tripId, amount: '1000' };
    manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT * FROM renters'))
        return [{ id: renterId, do_not_rent: false }];
      if (sql.includes('SELECT rental_status FROM vehicles'))
        return [{ rental_status: 'available' }];
      if (sql.includes('SELECT id FROM vehicles'))
        return [{ id: vehicleId }];
      if (sql.includes('SELECT id FROM drivers'))
        return [{ id: driverId }];
      if (sql.includes("status IN ('booked','ongoing')")) return [];
      if (sql.includes('SELECT next_rental_invoice_seq'))
        return [{ current_sequence: 1, rental_invoice_prefix: 'TRIP-' }];
      if (sql.includes('INSERT INTO rental_trips')) return [trip];
      if (sql.includes('INSERT INTO rental_trip_payments')) return [payment];
      return [];
    });

    await expect(service.createTrip({
      renterId,
      vehicleId,
      driverId,
      startsAt: '2025-01-15T10:00:00.000Z',
      expectedEndAt: '2025-01-16T10:00:00.000Z',
      finalAmount: '1000',
      paymentDate: '2025-01-16',
      paymentMode: 'upi',
    })).resolves.toEqual(trip);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining("actual_end_at, status, net_profit"),
      expect.arrayContaining([tenantId, '1000']),
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO rental_trip_payments'),
      [
        tenantId,
        tripId,
        '1000',
        '2025-01-16',
        'upi',
        '55555555-5555-4555-8555-555555555555',
      ],
    );
  });

  it('creates unpaid completed trips without recording a payment', async () => {
    const renterId = '77777777-7777-4777-8777-777777777777';
    const vehicleId = '66666666-6666-4666-8666-666666666666';
    const trip = {
      id: tripId,
      status: 'completed',
      final_amount: '1000',
      total_received: '0',
      balance_due: '1000',
      net_profit: '0',
    };
    manager.query.mockImplementation((sql: string) => {
      if (sql.includes('SELECT * FROM renters'))
        return [{ id: renterId, do_not_rent: false }];
      if (sql.includes('SELECT rental_status FROM vehicles'))
        return [{ rental_status: 'available' }];
      if (sql.includes('SELECT id FROM vehicles'))
        return [{ id: vehicleId }];
      if (sql.includes('SELECT id FROM drivers'))
        return [{ id: driverId }];
      if (sql.includes("status IN ('booked','ongoing')")) return [];
      if (sql.includes('SELECT next_rental_invoice_seq'))
        return [{ current_sequence: 1, rental_invoice_prefix: 'TRIP-' }];
      if (sql.includes('INSERT INTO rental_trips')) return [trip];
      return [];
    });

    await expect(
      service.createTrip({
        renterId,
        vehicleId,
        driverId,
        startsAt: '2025-01-15T10:00:00.000Z',
        expectedEndAt: '2025-01-16T10:00:00.000Z',
        finalAmount: '1000',
        paymentStatus: 'unpaid',
      }),
    ).resolves.toEqual(trip);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('$24::numeric,$25::numeric,$26::numeric'),
      expect.arrayContaining([tenantId, '1000', '0', '1000']),
    );
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO rental_trip_payments'),
      expect.anything(),
    );
  });

  it('rejects non-positive renter payments', async () => {
    await expect(
      service.createTripPayment(tripId, {
        amount: '0',
        paymentDate: '2025-02-01',
        paymentMode: 'cash',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO rental_trip_payments'),
      expect.anything(),
    );
  });
});
