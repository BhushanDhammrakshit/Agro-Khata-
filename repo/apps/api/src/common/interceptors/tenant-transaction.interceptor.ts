import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Observable, from } from 'rxjs';
import { TenantContextService } from '../tenant-context/tenant-context.service';
import { SubscriptionStatus, Tenant } from '../../entities/tenant.entity';

/**
 * Wraps every HTTP request in a single DB transaction (one pooled connection
 * per request). If the request is authenticated (JwtAuthGuard already ran and
 * populated req.user), binds Postgres session var `app.tenant_id` for that
 * transaction so Row Level Security scopes every query to the caller's tenant.
 * Commits on success, rolls back on any thrown error.
 */
@Injectable()
export class TenantTransactionInterceptor implements NestInterceptor {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantContext: TenantContextService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    return from(this.handle(req, next));
  }

  private async handle(req: any, next: CallHandler): Promise<unknown> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const tenantId: string | undefined = req.user?.tenantId;

    try {
      const result = await this.tenantContext.run(
        { tenantId, userId: req.user?.sub, manager: queryRunner.manager },
        async () => {
          if (tenantId) {
            await queryRunner.manager.query(
              `SELECT set_config('app.tenant_id', $1, true)`,
              [tenantId],
            );
            const tenant = await queryRunner.manager
              .getRepository(Tenant)
              .findOne({
                select: {
                  id: true,
                  isActive: true,
                  subscriptionStatus: true,
                  trialEndsAt: true,
                  currentPeriodEnd: true,
                },
                where: { id: tenantId },
              });
            if (!tenant?.isActive) {
              throw new UnauthorizedException(
                'This company is disabled. Contact a superadmin to restore access.',
              );
            }
            if (
              isWriteRequest(req.method) &&
              !isSubscriptionExempt(req.originalUrl ?? req.url) &&
              isSubscriptionExpired(tenant.subscriptionStatus, tenant.trialEndsAt, tenant.currentPeriodEnd)
            ) {
              throw new ForbiddenException(
                'This subscription has expired. Your data remains available in read-only mode; contact support to reactivate your plan.',
              );
            }
          }
          return firstValueFromObservable(next.handle());
        },
      );
      await queryRunner.commitTransaction();
      return result;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }
}

function isWriteRequest(method?: string): boolean {
  return Boolean(method && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()));
}

function isSubscriptionExempt(url?: string): boolean {
  const path = url?.split('?')[0] ?? '';
  return path.endsWith('/auth/logout') || path.endsWith('/auth/switch-company');
}

function isSubscriptionExpired(
  status: SubscriptionStatus | undefined,
  trialEndsAt?: Date | null,
  currentPeriodEnd?: Date | null,
  now = new Date(),
): boolean {
  if (
    status === SubscriptionStatus.PAST_DUE ||
    status === SubscriptionStatus.CANCELLED ||
    status === SubscriptionStatus.SUSPENDED
  ) {
    return true;
  }
  if (status === SubscriptionStatus.TRIAL && trialEndsAt) {
    return new Date(trialEndsAt).getTime() <= now.getTime();
  }
  return status === SubscriptionStatus.ACTIVE && currentPeriodEnd
    ? new Date(currentPeriodEnd).getTime() <= now.getTime()
    : false;
}

function firstValueFromObservable<T>(obs$: Observable<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    obs$.subscribe({ next: resolve, error: reject });
  });
}
