import { AppConfigService } from '../../common/config/app-config.service';
import { AppError } from '../../common/errors/app-error';
import { OperationalLogService } from '../../common/logging/operational-log.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QuotaService, R2_STORAGE_RESOURCE } from './quota.service';

/**
 * Deterministic unit tests for quota thresholds (Req 10.8, 19.8, 19.9) using a
 * mocked Prisma so usage ratios are controlled precisely (avoids the shared
 * global QuotaUsage row in integration).
 */
describe('QuotaService thresholds (Req 10.8, 19.8, 19.9)', () => {
  const LIMIT = 1_000_000;

  function makeService(usedBytes: number) {
    const prisma = {
      quotaUsage: {
        findUnique: jest.fn().mockResolvedValue({
          resource: R2_STORAGE_RESOURCE,
          usedValue: BigInt(usedBytes),
          limitValue: BigInt(LIMIT),
        }),
      },
    } as unknown as PrismaService;
    const config = {
      r2: { storageLimitBytes: LIMIT },
    } as unknown as AppConfigService;
    const opLog = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as OperationalLogService;
    return new QuotaService(prisma, config, opLog);
  }

  it('allows presign below 90% usage', async () => {
    const service = makeService(LIMIT * 0.5);
    await expect(service.assertPresignAllowed()).resolves.toBeUndefined();
  });

  it('suspends presign at >= 90% usage with 507 (Req 10.8)', async () => {
    const service = makeService(Math.trunc(LIMIT * 0.95));
    await expect(service.assertPresignAllowed()).rejects.toBeInstanceOf(AppError);
    try {
      await service.assertPresignAllowed();
    } catch (e) {
      expect((e as AppError).getStatus()).toBe(507);
    }
  });

  it('rejects with 507 when the quota is exceeded (Req 19.9)', async () => {
    const service = makeService(LIMIT + 1);
    try {
      await service.assertPresignAllowed();
      fail('expected 507');
    } catch (e) {
      expect((e as AppError).getStatus()).toBe(507);
    }
  });

  it('reports warn=true at >= 80% and suspended=true at >= 90%', async () => {
    const warn = await makeService(Math.trunc(LIMIT * 0.85)).getR2StorageStatus();
    expect(warn.warn).toBe(true);
    expect(warn.suspended).toBe(false);

    const suspended = await makeService(Math.trunc(LIMIT * 0.92)).getR2StorageStatus();
    expect(suspended.warn).toBe(true);
    expect(suspended.suspended).toBe(true);
  });
});
