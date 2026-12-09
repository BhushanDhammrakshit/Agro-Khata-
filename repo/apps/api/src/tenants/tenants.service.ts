import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { TenantContextService } from '../common/tenant-context/tenant-context.service';
import { AuditLogService } from '../common/audit/audit-log.service';
import { BusinessType, SubscriptionPlan, SubscriptionStatus, Tenant } from '../entities/tenant.entity';
import { User, UserRole } from '../entities/user.entity';
import { RegisterTenantDto } from './dto/register-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { AuditLog } from '../entities/audit-log.entity';
import { SUPERADMIN_CONNECTION } from '../superadmin/superadmin-database.module';
import { TRIAL_DURATION_DAYS } from '../subscriptions/plan-catalog';

@Injectable()
export class TenantsService {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly auditLog: AuditLogService,
    @InjectDataSource(SUPERADMIN_CONNECTION) private readonly registrationDataSource: DataSource,
  ) {}

  async register(dto: RegisterTenantDto): Promise<{ tenant: Tenant; owner: Partial<User> }> {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const trialStartedAt = new Date();
    const trialEndsAt = new Date(trialStartedAt);
    trialEndsAt.setUTCDate(trialEndsAt.getUTCDate() + TRIAL_DURATION_DAYS);
    return this.registrationDataSource.transaction(async (manager) => {
      const tenant = await manager.getRepository(Tenant).save(
        manager.getRepository(Tenant).create({
          name: dto.companyName,
          legalName: dto.legalName,
          address: dto.address,
          contactPhone: dto.ownerPhone,
          contactEmail: dto.contactEmail,
          pan: dto.pan,
          businessType: dto.businessType ?? BusinessType.RETAIL,
          subscriptionPlan: dto.subscriptionPlan ?? SubscriptionPlan.GROWTH,
          subscriptionStatus: SubscriptionStatus.TRIAL,
          trialStartedAt,
          trialEndsAt,
          rentalInvoicePrefix: dto.businessType === BusinessType.VEHICLE_RENTAL
            ? (dto.rentalInvoicePrefix?.trim() || 'TRIP-')
            : undefined,
        }),
      );

      const owner = await manager.getRepository(User).save(
        manager.getRepository(User).create({
          tenantId: tenant.id,
          phone: dto.ownerPhone,
          name: dto.ownerName,
          email: dto.ownerEmail,
          passwordHash,
          role: UserRole.OWNER,
        }),
      );

      if (tenant.businessType === BusinessType.VEHICLE_RENTAL) {
        await manager.query(
          `INSERT INTO rental_settings
            (tenant_id, default_pricing_unit, gst_enabled, gst_rate, reminder_lead_days, invoice_terms)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (tenant_id) DO UPDATE SET
             default_pricing_unit = EXCLUDED.default_pricing_unit,
             gst_enabled = EXCLUDED.gst_enabled,
             gst_rate = EXCLUDED.gst_rate,
             reminder_lead_days = EXCLUDED.reminder_lead_days`,
          [
            tenant.id,
            dto.defaultPricingUnit ?? 'per_day',
            dto.gstEnabled ?? false,
            dto.gstRate ?? 0,
            dto.reminderLeadDays ?? 30,
            dto.address ? null : null,
          ],
        );
      }

      const auditRepo = manager.getRepository(AuditLog);
      await auditRepo.save([
        auditRepo.create({
          tenantId: tenant.id,
          action: 'tenant.created',
          entityType: 'tenant',
          entityId: tenant.id,
          afterData: tenant,
        }),
        auditRepo.create({
          tenantId: tenant.id,
          action: 'user.created',
          entityType: 'user',
          entityId: owner.id,
          afterData: { name: owner.name, email: owner.email, role: owner.role },
        }),
      ]);

      return {
        tenant,
        owner: { id: owner.id, name: owner.name, email: owner.email, role: owner.role },
      };
    });
  }

  async getMyTenant(): Promise<Tenant> {
    const manager = this.tenantContext.getManager();
    const tenantId = this.tenantContext.getTenantIdOrThrow();
    return manager.getRepository(Tenant).findOneByOrFail({ id: tenantId });
  }

  async updateMyTenant(dto: UpdateTenantDto): Promise<Tenant> {
    const manager = this.tenantContext.getManager();
    const tenantId = this.tenantContext.getTenantIdOrThrow();
    const before = await manager.getRepository(Tenant).findOneByOrFail({ id: tenantId });
    await manager.getRepository(Tenant).update(tenantId, dto);
    const after = await manager.getRepository(Tenant).findOneByOrFail({ id: tenantId });
    await this.auditLog.record({ action: 'tenant.updated', entityType: 'tenant', entityId: tenantId, before, after });
    return after;
  }

  async disableMyTenant(userId: string): Promise<{ message: string }> {
    const tenantId = this.tenantContext.getTenantIdOrThrow();
    return this.registrationDataSource.transaction(async (manager) => {
      const tenantRepo = manager.getRepository(Tenant);
      const before = await tenantRepo.findOneByOrFail({ id: tenantId });
      if (!before.isActive) {
        throw new ConflictException('This company is already disabled.');
      }

      await tenantRepo.update(tenantId, { isActive: false });
      const after = await tenantRepo.findOneByOrFail({ id: tenantId });
      const auditRepo = manager.getRepository(AuditLog);
      await auditRepo.save(
        auditRepo.create({
          tenantId,
          userId,
          action: 'tenant.disabled',
          entityType: 'tenant',
          entityId: tenantId,
          beforeData: before,
          afterData: after,
        }),
      );

      return {
        message: 'Company disabled. Contact a superadmin to restore access.',
      };
    });
  }
}
