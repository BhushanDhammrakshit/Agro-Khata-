import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContextService } from '../common/tenant-context/tenant-context.service';
import { Tenant, SubscriptionPlan } from '../entities/tenant.entity';
import { User } from '../entities/user.entity';
import { Vehicle } from '../entities/vehicle.entity';
import { PLAN_CATALOG } from './plan-catalog';

@Injectable()
export class SubscriptionsService {
  constructor(private readonly tenantContext: TenantContextService) {}

  listPlans() {
    return Object.entries(PLAN_CATALOG).map(([code, plan]) => ({ code, ...plan }));
  }

  async getCurrentSubscription() {
    const manager = this.tenantContext.getManager();
    const tenantId = this.tenantContext.getTenantIdOrThrow();
    const tenant = await manager.getRepository(Tenant).findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Company not found.');

    const plan = PLAN_CATALOG[tenant.subscriptionPlan];
    const [activeUsers, activeVehicles] = await Promise.all([
      manager.getRepository(User).count({ where: { tenantId, isActive: true } }),
      manager.getRepository(Vehicle).count({ where: { tenantId, isActive: true } }),
    ]);
    const invoiceRows: { count: string }[] = await manager.query(
      `SELECT
         (SELECT COUNT(*) FROM sales_invoices WHERE tenant_id = $1 AND created_at >= date_trunc('month', now())) +
         (SELECT COUNT(*) FROM purchase_invoices WHERE tenant_id = $1 AND created_at >= date_trunc('month', now()))
         AS count`,
      [tenantId],
    );

    return {
      planCode: tenant.subscriptionPlan,
      planName: plan.name,
      status: tenant.subscriptionStatus,
      trialStartedAt: tenant.trialStartedAt ?? null,
      trialEndsAt: tenant.trialEndsAt ?? null,
      currentPeriodEnd: tenant.currentPeriodEnd ?? null,
      limits: {
        users: plan.maxUsers,
        monthlyInvoices: plan.monthlyInvoiceLimit,
        vehicles: plan.maxVehicles,
      },
      usage: {
        users: activeUsers,
        vehicles: activeVehicles,
        invoicesThisMonth: Number(invoiceRows[0]?.count ?? 0),
      },
    };
  }

  async assertCanInviteUser(): Promise<void> {
    const { tenantId, plan, manager } = await this.getTenantPlan();
    await manager.query('SELECT id FROM tenants WHERE id = $1 FOR UPDATE', [tenantId]);
    const count = await manager.getRepository(User).count({ where: { tenantId, isActive: true } });
    if (count >= plan.maxUsers) {
      throw new ForbiddenException(
        `Your ${plan.name} plan allows up to ${plan.maxUsers} user${plan.maxUsers === 1 ? '' : 's'}. Upgrade your plan to add more.`,
      );
    }
  }

  async assertCanCreateInvoice(): Promise<void> {
    const { tenantId, plan, manager } = await this.getTenantPlan();
    if (plan.monthlyInvoiceLimit === null) return;

    await manager.query('SELECT id FROM tenants WHERE id = $1 FOR UPDATE', [tenantId]);
    const result: { count: string }[] = await manager.query(
      `SELECT
         (SELECT COUNT(*) FROM sales_invoices WHERE tenant_id = $1 AND created_at >= date_trunc('month', now())) +
         (SELECT COUNT(*) FROM purchase_invoices WHERE tenant_id = $1 AND created_at >= date_trunc('month', now()))
         AS count`,
      [tenantId],
    );
    if (Number(result[0]?.count ?? 0) >= plan.monthlyInvoiceLimit) {
      throw new ForbiddenException(
        `Your ${plan.name} plan includes ${plan.monthlyInvoiceLimit} invoices per month. Upgrade your plan to create more.`,
      );
    }
  }

  async assertCanAddVehicle(): Promise<void> {
    const { tenantId, plan, manager } = await this.getTenantPlan();
    if (plan.maxVehicles === null) return;

    await manager.query('SELECT id FROM tenants WHERE id = $1 FOR UPDATE', [tenantId]);
    const count = await manager.getRepository(Vehicle).count({ where: { tenantId, isActive: true } });
    if (count >= plan.maxVehicles) {
      throw new ForbiddenException(
        `Your ${plan.name} plan includes up to ${plan.maxVehicles} active vehicles. Upgrade your plan to add more.`,
      );
    }
  }

  private async getTenantPlan() {
    const manager = this.tenantContext.getManager();
    const tenantId = this.tenantContext.getTenantIdOrThrow();
    const tenant = await manager.getRepository(Tenant).findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Company not found.');
    const plan = PLAN_CATALOG[tenant.subscriptionPlan as SubscriptionPlan];
    if (!plan) throw new ForbiddenException('This company has an invalid subscription plan.');
    return { tenantId, manager, plan };
  }
}
