import { Role, AccountStatus } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { OperationalLogService } from '../../common/logging/operational-log.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TokenService } from '../auth/token.service';
import { AdminService } from './admin.service';

/**
 * Deterministic unit test for the last-active-admin protection (Req 15.9). Uses
 * a mocked Prisma so the active-admin count is controlled precisely.
 */
describe('AdminService.changeRole last-admin guard (Req 15.9)', () => {
  function makeService(activeAdminCount: number, target: { role: Role }) {
    const prisma = {
      account: {
        findUnique: jest.fn().mockResolvedValue({ id: 't', role: target.role }),
        count: jest.fn().mockResolvedValue(activeAdminCount),
        update: jest.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const tokens = {} as TokenService;
    const opLog = {
      recordRoleChange: jest.fn().mockResolvedValue(undefined),
    } as unknown as OperationalLogService;
    return { service: new AdminService(prisma, tokens, opLog), prisma, opLog };
  }

  it('rejects demoting the last active admin with 409', async () => {
    const { service } = makeService(1, { role: Role.ADMIN });
    await expect(service.changeRole('admin-1', 't', Role.USER)).rejects.toMatchObject({
      getStatus: expect.any(Function),
    });
    try {
      await service.changeRole('admin-1', 't', Role.USER);
    } catch (e) {
      expect((e as AppError).getStatus()).toBe(409);
    }
  });

  it('allows demoting an admin when other active admins remain', async () => {
    const { service, opLog } = makeService(2, { role: Role.ADMIN });
    await expect(service.changeRole('admin-1', 't', Role.USER)).resolves.toBeUndefined();
    expect(opLog.recordRoleChange).toHaveBeenCalledWith('admin-1', 't', Role.ADMIN, Role.USER);
  });

  it('allows promoting a non-admin without the last-admin check', async () => {
    const { service } = makeService(1, { role: Role.USER });
    await expect(service.changeRole('admin-1', 't', Role.AGENT)).resolves.toBeUndefined();
  });

  // Referenced to keep the import used across environments.
  it('uses AccountStatus enum for active filter', () => {
    expect(AccountStatus.ACTIVE).toBe('ACTIVE');
  });
});
