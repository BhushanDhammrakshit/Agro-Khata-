import { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { TenantTransactionInterceptor } from './tenant-transaction.interceptor';
import { SubscriptionStatus } from '../../entities/tenant.entity';

describe('TenantTransactionInterceptor', () => {
  function createInterceptor(
    isActive: boolean,
    method = 'GET',
    subscription: {
      subscriptionStatus?: SubscriptionStatus;
      trialEndsAt?: Date;
      currentPeriodEnd?: Date;
    } = { subscriptionStatus: SubscriptionStatus.ACTIVE },
  ) {
    const repository = {
      findOne: jest.fn().mockResolvedValue({ id: 'tenant-id', isActive, ...subscription }),
    };
    const manager = {
      query: jest.fn(),
      getRepository: jest.fn().mockReturnValue(repository),
    };
    const queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager,
    };
    const dataSource = {
      createQueryRunner: jest.fn().mockReturnValue(queryRunner),
    };
    const tenantContext = {
      run: jest.fn((_context, callback: () => Promise<unknown>) => callback()),
    };
    const interceptor = new TenantTransactionInterceptor(
      dataSource as never,
      tenantContext as never,
    );
    const httpRequest = { method, originalUrl: '/api/test', user: { tenantId: 'tenant-id' } };
    const context = {
      switchToHttp: () => ({
        getRequest: () => httpRequest,
      }),
    } as ExecutionContext;
    const handle = jest.fn(() => of('ok'));
    const next = { handle };

    return {
      interceptor,
      context,
      next,
      handle,
      queryRunner,
      manager,
      repository,
      httpRequest,
    };
  }

  it('continues requests for active tenants', async () => {
    const { interceptor, context, next, queryRunner, repository } =
      createInterceptor(true);

    await expect(
      lastValueFrom(interceptor.intercept(context, next)),
    ).resolves.toBe('ok');
    expect(repository.findOne).toHaveBeenCalledWith({
      select: {
        id: true,
        isActive: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        currentPeriodEnd: true,
      },
      where: { id: 'tenant-id' },
    });
    expect(queryRunner.commitTransaction).toHaveBeenCalled();
  });

  it('rejects requests for disabled tenants', async () => {
    const { interceptor, context, next, handle, queryRunner } =
      createInterceptor(false);

    await expect(
      lastValueFrom(interceptor.intercept(context, next)),
    ).rejects.toThrow('This company is disabled.');
    expect(handle).not.toHaveBeenCalled();
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('keeps expired trial data readable but blocks writes', async () => {
    const expiredTrial = {
      subscriptionStatus: SubscriptionStatus.TRIAL,
      trialEndsAt: new Date(Date.now() - 1000),
    };
    const read = createInterceptor(true, 'GET', expiredTrial);
    await expect(lastValueFrom(read.interceptor.intercept(read.context, read.next))).resolves.toBe('ok');

    const write = createInterceptor(true, 'POST', expiredTrial);
    await expect(lastValueFrom(write.interceptor.intercept(write.context, write.next))).rejects.toThrow(
      'read-only mode',
    );
    expect(write.handle).not.toHaveBeenCalled();
    expect(write.queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('allows expired tenants to log out and switch companies', async () => {
    const expiredTrial = {
      subscriptionStatus: SubscriptionStatus.TRIAL,
      trialEndsAt: new Date(Date.now() - 1000),
    };
    for (const path of ['/api/auth/logout', '/api/auth/switch-company']) {
      const request = createInterceptor(true, 'POST', expiredTrial);
      request.httpRequest.originalUrl = path;
      await expect(lastValueFrom(request.interceptor.intercept(request.context, request.next))).resolves.toBe('ok');
    }
  });
});
