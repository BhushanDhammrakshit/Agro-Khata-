import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BusinessType, Tenant } from '../../entities/tenant.entity';
import { TenantContextService } from '../tenant-context/tenant-context.service';

export const BUSINESS_TYPES_KEY = 'businessTypes';
export const BusinessTypes = (...types: BusinessType[]) =>
  SetMetadata(BUSINESS_TYPES_KEY, types);

@Injectable()
export class BusinessTypeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantContext: TenantContextService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const types = this.reflector.getAllAndOverride<BusinessType[]>(BUSINESS_TYPES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!types?.length) return true;

    const tenant = await this.tenantContext.getManager()
      .getRepository(Tenant)
      .findOneBy({ id: this.tenantContext.getTenantIdOrThrow() });
    if (!tenant || !types.includes(tenant.businessType)) {
      throw new ForbiddenException('This feature is not available for the active business type.');
    }
    return true;
  }
}
