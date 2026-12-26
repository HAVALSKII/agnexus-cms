import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

describe('AuditController', () => {
  let controller: AuditController;

  const auditService = {
    findAll: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new AuditController(auditService as unknown as AuditService);
  });

  it('passes query filters to the service', async () => {
    const dto = {
      page: 2,
      limit: 10,
      action: 'user.created',
    };

    auditService.findAll.mockResolvedValue({ items: [] });

    await expect(controller.findAll(dto)).resolves.toEqual({
      items: [],
    });

    expect(auditService.findAll).toHaveBeenCalledWith(dto);
  });
});
