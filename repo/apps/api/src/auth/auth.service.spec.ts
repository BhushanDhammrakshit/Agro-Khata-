import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('rejects password login when the selected company is disabled', async () => {
    const tenantRepository = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'tenant-id', isActive: false }),
    };
    const preAuthDataSource = {
      manager: { getRepository: jest.fn().mockReturnValue(tenantRepository) },
    };
    const tenantContext = { getManager: jest.fn(), setTenantId: jest.fn() };
    const service = new AuthService(
      tenantContext as never,
      {} as never,
      {} as never,
      preAuthDataSource as never,
    );

    await expect(
      service.passwordLogin('owner@example.com', 'tenant-id', 'password'),
    ).rejects.toThrow(UnauthorizedException);
    expect(tenantRepository.findOne).toHaveBeenCalledWith({
      select: { id: true, isActive: true },
      where: { id: 'tenant-id' },
    });
    expect(tenantContext.getManager).not.toHaveBeenCalled();
  });
});
