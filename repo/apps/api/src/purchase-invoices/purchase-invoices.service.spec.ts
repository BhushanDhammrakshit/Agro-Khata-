import { BadRequestException } from '@nestjs/common';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantContextService } from '../common/tenant-context/tenant-context.service';
import { PurchaseInvoicesService } from './purchase-invoices.service';

describe('PurchaseInvoicesService pagination', () => {
  const query = {
    innerJoin: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    clone: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(13),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getRawAndEntities: jest.fn().mockResolvedValue({
      entities: [{ id: 'invoice-11' }],
      raw: [{ partyName: 'Supplier' }],
    }),
  };
  const manager = {
    getRepository: jest.fn().mockReturnValue({
      createQueryBuilder: jest.fn().mockReturnValue(query),
    }),
  };
  const tenantContext = {
    getManager: jest.fn().mockReturnValue(manager),
    getTenantIdOrThrow: jest.fn().mockReturnValue('tenant-id'),
  };
  const service = new PurchaseInvoicesService(
    tenantContext as unknown as TenantContextService,
    {} as unknown as AuditLogService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    query.getCount.mockResolvedValue(13);
    query.getRawAndEntities.mockResolvedValue({
      entities: [{ id: 'invoice-11' }],
      raw: [{ partyName: 'Supplier' }],
    });
  });

  it('limits the page to ten invoices and clamps requests past the last page', async () => {
    const result = await service.listPage(99);

    expect(query.getCount).toHaveBeenCalledTimes(1);
    expect(query.skip).toHaveBeenCalledWith(10);
    expect(query.take).toHaveBeenCalledWith(10);
    expect(result).toEqual({
      rows: [{ id: 'invoice-11', partyName: 'Supplier' }],
      total: 13,
      page: 2,
      pageSize: 10,
    });
  });

  it('rejects invalid page numbers before querying', async () => {
    await expect(service.listPage(0)).rejects.toThrow(BadRequestException);
    expect(manager.getRepository).not.toHaveBeenCalled();
  });
});
