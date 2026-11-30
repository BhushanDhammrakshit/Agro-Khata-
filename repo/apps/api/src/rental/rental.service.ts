import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantContextService } from '../common/tenant-context/tenant-context.service';
import { BusinessType, Tenant } from '../entities/tenant.entity';
import {
  CreateDriverPayoutDto,
  CreateRentalExpenseDto,
  CreateMaintenanceDto,
  CreateRenterDto,
  CreateRentalTripDto,
  CreateVehicleDocumentDto,
  UpdateRenterDto,
  UpdateMaintenanceStatusDto,
  UpdateTripStatusDto,
} from './rental.dto';

type DbRow = Record<string, unknown> & { id: string };

@Injectable()
export class RentalService {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly auditLog: AuditLogService,
  ) {}

  private get manager() {
    return this.tenantContext.getManager();
  }

  private get tenantId() {
    return this.tenantContext.getTenantIdOrThrow();
  }

  async listRenters(): Promise<DbRow[]> {
    await this.ensureRentalBusiness();
    return this.manager.query(
      `SELECT r.*,
        (SELECT COUNT(*)::int FROM rental_trips t WHERE t.tenant_id=r.tenant_id AND t.renter_id=r.id) AS total_trips,
        COALESCE((SELECT SUM(t.balance_due) FROM rental_trips t WHERE t.tenant_id=r.tenant_id AND t.renter_id=r.id), 0)::numeric(14,2) AS outstanding_balance
       FROM renters r WHERE r.tenant_id=$1 ORDER BY r.name`,
      [this.tenantId],
    );
  }

  async createRenter(dto: CreateRenterDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    const [renter] = await this.manager.query(
      `INSERT INTO renters
        (tenant_id, name, phone, alternate_phone, address, renter_type, gstin,
         id_proof_type, id_proof_number, id_proof_file, notes, do_not_rent, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [
        this.tenantId,
        dto.name.trim(),
        dto.phone ?? null,
        dto.alternatePhone ?? null,
        dto.address ?? null,
        dto.renterType ?? 'individual',
        dto.gstin ?? null,
        dto.idProofType ?? null,
        dto.idProofNumber ?? null,
        dto.idProofFile ?? null,
        dto.notes ?? null,
        dto.doNotRent ?? false,
        this.tenantContext.getUserId() ?? null,
      ],
    );
    await this.auditLog.record({
      action: 'renter.created',
      entityType: 'renter',
      entityId: renter.id,
      after: renter,
    });
    return renter;
  }

  async updateRenter(id: string, dto: UpdateRenterDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    const before = await this.findRenter(id);
    const [after] = await this.manager.query(
      `UPDATE renters SET name=$3, phone=$4, alternate_phone=$5, address=$6, renter_type=$7,
        gstin=$8, id_proof_type=$9, id_proof_number=$10, id_proof_file=$11, notes=$12,
        do_not_rent=$13, updated_at=now()
       WHERE tenant_id=$1 AND id=$2 RETURNING *`,
      [
        this.tenantId,
        id,
        dto.name,
        dto.phone ?? null,
        dto.alternatePhone ?? null,
        dto.address ?? null,
        dto.renterType ?? 'individual',
        dto.gstin ?? null,
        dto.idProofType ?? null,
        dto.idProofNumber ?? null,
        dto.idProofFile ?? null,
        dto.notes ?? null,
        dto.doNotRent ?? false,
      ],
    );
    await this.auditLog.record({
      action: 'renter.updated',
      entityType: 'renter',
      entityId: id,
      before,
      after,
    });
    return after;
  }

  async deleteRenter(id: string): Promise<{ id: string }> {
    await this.ensureRentalBusiness();
    const before = await this.findRenter(id);
    const [{ count }] = (await this.manager.query(
      'SELECT COUNT(*)::int AS count FROM rental_trips WHERE tenant_id=$1 AND renter_id=$2',
      [this.tenantId, id],
    )) as { count: number }[];
    if (count)
      throw new ConflictException(
        'This renter has trip history and cannot be deleted.',
      );
    await this.manager.query(
      'DELETE FROM renters WHERE tenant_id=$1 AND id=$2',
      [this.tenantId, id],
    );
    await this.auditLog.record({
      action: 'renter.deleted',
      entityType: 'renter',
      entityId: id,
      before,
    });
    return { id };
  }

  private async findRenter(id: string): Promise<DbRow> {
    const [renter] = await this.manager.query(
      'SELECT * FROM renters WHERE tenant_id=$1 AND id=$2',
      [this.tenantId, id],
    );
    if (!renter) throw new NotFoundException('Renter not found.');
    return renter;
  }

  async listTrips(): Promise<DbRow[]> {
    await this.ensureRentalBusiness();
    return this.manager.query(
      `SELECT t.*, r.name AS renter_name, v.vehicle_no, v.name AS vehicle_name, d.name AS driver_name
       FROM rental_trips t
       JOIN renters r ON r.id=t.renter_id AND r.tenant_id=t.tenant_id
       JOIN vehicles v ON v.id=t.vehicle_id AND v.tenant_id=t.tenant_id
       LEFT JOIN drivers d ON d.id=t.driver_id AND d.tenant_id=t.tenant_id
       WHERE t.tenant_id=$1 ORDER BY t.starts_at DESC`,
      [this.tenantId],
    );
  }

  async createTrip(dto: CreateRentalTripDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    const start = new Date(dto.startsAt);
    const end = new Date(dto.expectedEndAt);
    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      throw new BadRequestException(
        'Expected end must be after the trip start.',
      );
    }

    await this.manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [dto.vehicleId],
    );
    if (dto.driverId) {
      await this.manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [dto.driverId],
      );
    }
    const renter = await this.findRenter(dto.renterId);
    await this.assertOwned('vehicles', dto.vehicleId, 'Vehicle');
    if (!dto.selfDrive && !dto.driverId) {
      throw new BadRequestException('Assign a driver or select self-drive.');
    }
    const [vehicleState] = await this.manager.query(
      'SELECT rental_status FROM vehicles WHERE tenant_id=$1 AND id=$2',
      [this.tenantId, dto.vehicleId],
    );
    if (
      vehicleState.rental_status === 'maintenance' ||
      vehicleState.rental_status === 'inactive'
    ) {
      throw new ConflictException(
        `Vehicle is currently ${vehicleState.rental_status}.`,
      );
    }
    if (dto.driverId && !dto.selfDrive)
      await this.assertOwned('drivers', dto.driverId, 'Driver');
    if (dto.selfDrive && dto.driverId) {
      throw new BadRequestException(
        'Choose self-drive or an assigned driver, not both.',
      );
    }

    const overlap = await this.manager.query(
      `SELECT id FROM rental_trips WHERE tenant_id=$1 AND status IN ('booked','ongoing')
       AND (vehicle_id=$2 OR ($3::uuid IS NOT NULL AND driver_id=$3))
       AND starts_at < $5 AND expected_end_at > $4 LIMIT 1`,
      [
        this.tenantId,
        dto.vehicleId,
        dto.selfDrive ? null : (dto.driverId ?? null),
        start,
        end,
      ],
    );
    if (overlap.length)
      throw new ConflictException(
        'The vehicle or driver is already booked during this time.',
      );

    const [sequenceRow] = await this.manager.query(
      `SELECT next_rental_invoice_seq AS current_sequence, rental_invoice_prefix
       FROM tenants WHERE id=$1 FOR UPDATE`,
      [this.tenantId],
    );
    if (!sequenceRow) {
      throw new NotFoundException(
        'The active business record could not be found. Sign in again and retry.',
      );
    }
    await this.manager.query(
      'UPDATE tenants SET next_rental_invoice_seq=next_rental_invoice_seq+1 WHERE id=$1',
      [this.tenantId],
    );
    const tripNo = `${sequenceRow.rental_invoice_prefix ?? 'TRIP-'}${String(sequenceRow.current_sequence).padStart(5, '0')}`;
    const advance = dto.advanceReceived ?? '0';
    const deposit = dto.securityDeposit ?? '0';
    const [trip] = await this.manager.query(
      `INSERT INTO rental_trips
        (tenant_id, trip_no, renter_id, vehicle_id, driver_id, self_drive, pickup_location,
         destination, starts_at, expected_end_at, pricing_type, rate, included_km,
         extra_km_rate, extra_hour_rate, discount, security_deposit, advance_received,
         total_received, balance_due, payment_mode, starting_fuel_level,
          start_condition_notes, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,0,$19,$20,$21,$22,$23)
       RETURNING *`,
      [
        this.tenantId,
        tripNo,
        dto.renterId,
        dto.vehicleId,
        dto.selfDrive ? null : (dto.driverId ?? null),
        dto.selfDrive ?? false,
        dto.pickupLocation,
        dto.destination,
        start,
        end,
        dto.pricingType,
        dto.rate,
        dto.includedKm ?? null,
        dto.extraKmRate ?? null,
        dto.extraHourRate ?? null,
        dto.discount ?? '0',
        deposit,
        advance,
        dto.paymentMode ?? null,
        dto.startingFuelLevel ?? null,
        dto.startConditionNotes ?? null,
        dto.notes ?? null,
        this.tenantContext.getUserId() ?? null,
      ],
    );
    await this.auditLog.record({
      action: 'rental_trip.created',
      entityType: 'rental_trip',
      entityId: trip.id,
      after: trip,
    });
    return renter.do_not_rent
      ? { ...trip, warning: 'This renter is marked do not rent.' }
      : trip;
  }

  async updateTripStatus(id: string, dto: UpdateTripStatusDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    const [before] = await this.manager.query(
      'SELECT * FROM rental_trips WHERE tenant_id=$1 AND id=$2 FOR UPDATE',
      [this.tenantId, id],
    );
    if (!before) throw new NotFoundException('Trip not found.');
    if (before.status === 'completed' || before.status === 'cancelled') {
      throw new ConflictException(
        'A completed or cancelled trip cannot be changed.',
      );
    }
    if (dto.status === 'ongoing' && before.status !== 'booked') {
      throw new ConflictException('Only a booked trip can be started.');
    }
    if (dto.status === 'completed' && before.status !== 'ongoing') {
      throw new ConflictException('Only an ongoing trip can be completed.');
    }

    const kmDriven = dto.kmDriven ?? null;
    if (dto.status === 'completed') {
      if (!dto.actualEndAt) {
        throw new BadRequestException(
          'Actual end date is required to complete a trip.',
        );
      }
      if (new Date(dto.actualEndAt) <= new Date(before.starts_at)) {
        throw new BadRequestException(
          'Actual end date must be after the trip start.',
        );
      }
      if (
        before.pricing_type === 'per_km' &&
        (kmDriven === null || Number(kmDriven) < 0)
      ) {
        throw new BadRequestException(
          'Kilometers driven are required for per-kilometer trips.',
        );
      }
    }

    const [after] = await this.manager.query(
      `UPDATE rental_trips SET status=$3, actual_end_at=$4, km_driven=$5,
        ending_fuel_level=$6, end_condition_notes=$7, extra_charges=$8,
        damage_charges=$9, deposit_refunded=$10,
        final_amount=CASE WHEN $3='completed' THEN
          GREATEST(0,
            CASE pricing_type
              WHEN 'per_day' THEN CEIL(EXTRACT(EPOCH FROM (COALESCE($4, expected_end_at)-starts_at))/86400) * rate
              WHEN 'per_hour' THEN CEIL(EXTRACT(EPOCH FROM (COALESCE($4, expected_end_at)-starts_at))/3600) * rate
              WHEN 'per_km' THEN $11 * rate
              ELSE rate
            END + $8 + $9 - discount)
          ELSE final_amount END,
        balance_due=CASE WHEN $3='completed' THEN
          GREATEST(0,
            CASE pricing_type
              WHEN 'per_day' THEN CEIL(EXTRACT(EPOCH FROM (COALESCE($4, expected_end_at)-starts_at))/86400) * rate
              WHEN 'per_hour' THEN CEIL(EXTRACT(EPOCH FROM (COALESCE($4, expected_end_at)-starts_at))/3600) * rate
              WHEN 'per_km' THEN $11 * rate
              ELSE rate
            END + $8 + $9 - discount) - total_received
          ELSE balance_due END,
        net_profit=CASE WHEN $3='completed' THEN
          GREATEST(0,
            CASE pricing_type
              WHEN 'per_day' THEN CEIL(EXTRACT(EPOCH FROM (COALESCE($4, expected_end_at)-starts_at))/86400) * rate
              WHEN 'per_hour' THEN CEIL(EXTRACT(EPOCH FROM (COALESCE($4, expected_end_at)-starts_at))/3600) * rate
              WHEN 'per_km' THEN $11 * rate
              ELSE rate
            END + $8 + $9 - discount) - total_expenses
          ELSE net_profit END,
        updated_at=now()
       WHERE tenant_id=$1 AND id=$2 RETURNING *`,
      [
        this.tenantId,
        id,
        dto.status,
        dto.actualEndAt ?? null,
        kmDriven,
        dto.endingFuelLevel ?? null,
        dto.endConditionNotes ?? null,
        dto.extraCharges ?? '0',
        dto.damageCharges ?? '0',
        dto.depositRefunded ?? '0',
        kmDriven,
      ],
    );
    if (dto.status === 'ongoing') {
      await this.manager.query(
        'UPDATE vehicles SET rental_status=$3 WHERE tenant_id=$1 AND id=$2',
        [this.tenantId, before.vehicle_id, 'on_trip'],
      );
    } else {
      await this.manager.query(
        `UPDATE vehicles SET rental_status=CASE
          WHEN EXISTS (SELECT 1 FROM rental_maintenance m
            WHERE m.tenant_id=$1 AND m.vehicle_id=$2 AND m.status='in_progress')
          THEN 'maintenance' ELSE 'available' END
         WHERE tenant_id=$1 AND id=$2`,
        [this.tenantId, before.vehicle_id],
      );
    }
    await this.auditLog.record({
      action: 'rental_trip.status_changed',
      entityType: 'rental_trip',
      entityId: id,
      before,
      after,
    });
    return after;
  }

  async listMaintenance(): Promise<DbRow[]> {
    await this.ensureRentalBusiness();
    return this.manager.query(
      `SELECT m.*, v.vehicle_no, v.name AS vehicle_name
       FROM rental_maintenance m JOIN vehicles v ON v.id=m.vehicle_id AND v.tenant_id=m.tenant_id
       WHERE m.tenant_id=$1 ORDER BY m.maintenance_date DESC, m.created_at DESC`,
      [this.tenantId],
    );
  }

  async createMaintenance(dto: CreateMaintenanceDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    await this.assertOwned('vehicles', dto.vehicleId, 'Vehicle');
    const [maintenance] = await this.manager.query(
      `INSERT INTO rental_maintenance
        (tenant_id, vehicle_id, maintenance_type, maintenance_date, odometer, garage_vendor,
         cost, description, bill_photo, next_service_date, next_service_km, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [
        this.tenantId,
        dto.vehicleId,
        dto.maintenanceType,
        dto.maintenanceDate,
        dto.odometer ?? null,
        dto.garageVendor ?? null,
        dto.cost,
        dto.description ?? null,
        dto.billPhoto ?? null,
        dto.nextServiceDate ?? null,
        dto.nextServiceKm ?? null,
        dto.status ?? 'completed',
        this.tenantContext.getUserId() ?? null,
      ],
    );
    if (maintenance.status === 'in_progress') {
      await this.manager.query(
        'UPDATE vehicles SET rental_status=$3 WHERE tenant_id=$1 AND id=$2',
        [this.tenantId, dto.vehicleId, 'maintenance'],
      );
    }
    await this.auditLog.record({
      action: 'rental_maintenance.created',
      entityType: 'rental_maintenance',
      entityId: maintenance.id,
      after: maintenance,
    });
    return maintenance;
  }

  async updateMaintenanceStatus(
    id: string,
    dto: UpdateMaintenanceStatusDto,
  ): Promise<DbRow> {
    await this.ensureRentalBusiness();
    const [before] = await this.manager.query(
      'SELECT * FROM rental_maintenance WHERE tenant_id=$1 AND id=$2',
      [this.tenantId, id],
    );
    if (!before) throw new NotFoundException('Maintenance record not found.');
    const [after] = await this.manager.query(
      'UPDATE rental_maintenance SET status=$3 WHERE tenant_id=$1 AND id=$2 RETURNING *',
      [this.tenantId, id, dto.status],
    );
    if (dto.status === 'in_progress') {
      await this.manager.query(
        'UPDATE vehicles SET rental_status=$3 WHERE tenant_id=$1 AND id=$2',
        [this.tenantId, before.vehicle_id, 'maintenance'],
      );
    } else {
      await this.manager.query(
        `UPDATE vehicles SET rental_status=CASE
          WHEN EXISTS (SELECT 1 FROM rental_trips t
            WHERE t.tenant_id=$1 AND t.vehicle_id=$2 AND t.status='ongoing')
          THEN 'on_trip' ELSE 'available' END
         WHERE tenant_id=$1 AND id=$2 AND rental_status='maintenance'`,
        [this.tenantId, before.vehicle_id],
      );
    }
    await this.auditLog.record({
      action: 'rental_maintenance.status_changed',
      entityType: 'rental_maintenance',
      entityId: id,
      before,
      after,
    });
    return after;
  }

  async listRentalExpenses(): Promise<DbRow[]> {
    await this.ensureRentalBusiness();
    return this.manager.query(
      `SELECT e.*, t.trip_no, v.vehicle_no, d.name AS driver_name
       FROM rental_expenses e
       LEFT JOIN rental_trips t ON t.id=e.trip_id AND t.tenant_id=e.tenant_id
       LEFT JOIN vehicles v ON v.id=e.vehicle_id AND v.tenant_id=e.tenant_id
       LEFT JOIN drivers d ON d.id=e.driver_id AND d.tenant_id=e.tenant_id
       WHERE e.tenant_id=$1 ORDER BY e.expense_date DESC, e.created_at DESC`,
      [this.tenantId],
    );
  }

  async createRentalExpense(dto: CreateRentalExpenseDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    const amount = Number(dto.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException(
        'Expense amount must be greater than zero.',
      );
    }

    let vehicleId = dto.vehicleId ?? null;
    let driverId: string | null = null;
    if (dto.expenseType === 'trip') {
      if (!dto.tripId)
        throw new BadRequestException('Select a trip for this expense.');
      const [trip] = await this.manager.query(
        'SELECT id, vehicle_id, driver_id, status FROM rental_trips WHERE tenant_id=$1 AND id=$2',
        [this.tenantId, dto.tripId],
      );
      if (!trip)
        throw new NotFoundException('Trip not found in this business.');
      vehicleId = trip.vehicle_id;
      driverId = trip.driver_id;
    } else if (vehicleId) {
      await this.assertOwned('vehicles', vehicleId, 'Vehicle');
    }

    const [expense] = await this.manager.query(
      `INSERT INTO rental_expenses
        (tenant_id, expense_type, trip_id, vehicle_id, driver_id, expense_date, category,
         amount, paid_by, payment_mode, bill_photo, litres, rate_per_litre, odometer, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [
        this.tenantId,
        dto.expenseType,
        dto.tripId ?? null,
        vehicleId,
        driverId,
        dto.expenseDate,
        dto.category,
        dto.amount,
        dto.paidBy,
        dto.paymentMode,
        dto.billPhoto ?? null,
        dto.litres ?? null,
        dto.ratePerLitre ?? null,
        dto.odometer ?? null,
        dto.notes ?? null,
        this.tenantContext.getUserId() ?? null,
      ],
    );
    if (dto.tripId) {
      await this.manager.query(
        `UPDATE rental_trips
         SET total_expenses=COALESCE(total_expenses,0)+$3,
             net_profit=CASE WHEN status='completed'
               THEN COALESCE(final_amount,0)-COALESCE(total_expenses,0)-$3
               ELSE net_profit END,
             updated_at=now()
         WHERE tenant_id=$1 AND id=$2`,
        [this.tenantId, dto.tripId, dto.amount],
      );
    }
    await this.auditLog.record({
      action: 'rental_expense.created',
      entityType: 'rental_expense',
      entityId: expense.id,
      after: expense,
    });
    return expense;
  }

  async listDriverPayouts(): Promise<DbRow[]> {
    await this.ensureRentalBusiness();
    return this.manager.query(
      `SELECT p.*, d.name AS driver_name,
        COALESCE((
          SELECT array_agg(t.trip_no ORDER BY t.trip_no)
          FROM driver_payout_trips pt
          JOIN rental_trips t ON t.id=pt.trip_id AND t.tenant_id=pt.tenant_id
          WHERE pt.tenant_id=p.tenant_id AND pt.driver_payout_id=p.id
        ), ARRAY[]::text[]) AS trip_numbers
       FROM driver_payouts p
       JOIN drivers d ON d.id=p.driver_id AND d.tenant_id=p.tenant_id
       WHERE p.tenant_id=$1 ORDER BY p.payment_date DESC`,
      [this.tenantId],
    );
  }

  async createDriverPayout(dto: CreateDriverPayoutDto): Promise<DbRow> {
    await this.ensureRentalBusiness();
    await this.assertOwned('drivers', dto.driverId, 'Driver');
    const tripIds = [...new Set(dto.tripIds)];
    if (tripIds.length !== dto.tripIds.length) {
      throw new BadRequestException('Select each trip only once.');
    }
    const matchingTrips = tripIds.length
      ? await this.manager.query(
          `SELECT id FROM rental_trips
           WHERE tenant_id=$1 AND driver_id=$2 AND id=ANY($3::uuid[])`,
          [this.tenantId, dto.driverId, tripIds],
        )
      : [];
    if (matchingTrips.length !== tripIds.length) {
      throw new BadRequestException(
        'Every selected trip must belong to this driver and business.',
      );
    }
    const [payout] = await this.manager.query(
      `INSERT INTO driver_payouts
        (tenant_id, driver_id, period_from, period_to, base_pay, trip_allowances,
         advances_deducted, net_paid, payment_date, payment_mode, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [
        this.tenantId,
        dto.driverId,
        dto.periodFrom,
        dto.periodTo,
        dto.basePay ?? '0',
        dto.tripAllowances ?? '0',
        dto.advancesDeducted ?? '0',
        dto.netPaid,
        dto.paymentDate,
        dto.paymentMode,
        dto.notes ?? null,
        this.tenantContext.getUserId() ?? null,
      ],
    );
    if (tripIds.length) {
      await this.manager.query(
        `INSERT INTO driver_payout_trips (tenant_id, driver_payout_id, trip_id)
         SELECT $1, $2, unnest($3::uuid[])`,
        [this.tenantId, payout.id, tripIds],
      );
    }
    await this.auditLog.record({
      action: 'driver_payout.created',
      entityType: 'driver_payout',
      entityId: payout.id,
      after: payout,
    });
    return payout;
  }

  async listVehicleDocuments(vehicleId: string): Promise<DbRow[]> {
    await this.ensureRentalBusiness();
    await this.assertOwned('vehicles', vehicleId, 'Vehicle');
    return this.manager.query(
      `SELECT id, tenant_id, vehicle_id, document_type, document_number, file_name, file_url, created_at
       FROM vehicle_documents WHERE tenant_id=$1 AND vehicle_id=$2 ORDER BY created_at DESC`,
      [this.tenantId, vehicleId],
    );
  }

  async createVehicleDocument(
    vehicleId: string,
    dto: CreateVehicleDocumentDto,
  ): Promise<DbRow> {
    await this.ensureRentalBusiness();
    await this.assertOwned('vehicles', vehicleId, 'Vehicle');
    const [document] = await this.manager.query(
      `INSERT INTO vehicle_documents
        (tenant_id, vehicle_id, document_type, document_number, file_name, file_url, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, tenant_id, vehicle_id, document_type, document_number, file_name, created_at`,
      [
        this.tenantId,
        vehicleId,
        dto.documentType,
        dto.documentNumber ?? null,
        dto.fileName ?? null,
        dto.fileData,
        this.tenantContext.getUserId() ?? null,
      ],
    );
    await this.auditLog.record({
      action: 'vehicle_document.created',
      entityType: 'vehicle_document',
      entityId: document.id,
      after: { ...document, file_url: '[stored]' },
    });
    return document;
  }

  private async assertOwned(
    table: 'vehicles' | 'drivers',
    id: string,
    label: string,
  ): Promise<void> {
    const rows = await this.manager.query(
      `SELECT id FROM ${table} WHERE tenant_id=$1 AND id=$2`,
      [this.tenantId, id],
    );
    if (!rows.length)
      throw new NotFoundException(`${label} not found in this business.`);
  }

  private async ensureRentalBusiness(): Promise<void> {
    const tenant = await this.manager.getRepository(Tenant).findOne({
      where: { id: this.tenantId },
      select: { id: true, businessType: true },
    });
    if (tenant?.businessType !== BusinessType.VEHICLE_RENTAL) {
      throw new ForbiddenException(
        'Rental features are only available for Vehicle Rental businesses.',
      );
    }
  }
}
