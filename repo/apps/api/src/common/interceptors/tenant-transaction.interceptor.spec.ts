import { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { TenantTransactionInterceptor } from './tenant-transaction.interceptor';

describe('TenantTransactionInterceptor', () => {
  function createInterceptor(isActive: boolean) {
    const repository = {
      findOne: jest.fn().mockResolvedValue({ id: 'tenant-id', isActive }),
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
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { tenantId: 'tenant-id' } }),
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
    };
  }

  it('continues requests for active tenants', async () => {
    const { interceptor, context, next, queryRunner, repository } =
      createInterceptor(true);

    await expect(
      lastValueFrom(interceptor.intercept(context, next)),
    ).resolves.toBe('ok');
    expect(repository.findOne).toHaveBeenCalledWith({
      select: { id: true, isActive: true },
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
});
