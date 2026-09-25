import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppError } from '../../common/errors/app-error';
import { OperationalLogService } from '../../common/logging/operational-log.service';
import { PrismaService } from '../../common/prisma/prisma.service';

export const R2_STORAGE_RESOURCE = 'r2_storage_bytes';
const WARN_THRESHOLD = 0.8; // 80% -> notify admin (Req 19.8)
const SUSPEND_THRESHOLD = 0.9; // 90% -> suspend presign (Req 10.8)

export interface QuotaStatus {
  resource: string;
  used: number;
  limit: number;
  ratio: number;
  warn: boolean; // >= 80%
  suspended: boolean; // >= 90%
}

/**
 * Tracks resource usage against Zero_Cost_Budget quotas (Req 10.8, 19.8, 19.9).
 * At 80% an admin notification is recorded; at >= 90% of R2 storage new
 * presigned uploads are suspended; exceeding the storage quota rejects new large
 * objects with 507.
 */
@Injectable()
export class QuotaService {
  private readonly logger = new Logger(QuotaService.name);
  private lastWarnedAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly opLog: OperationalLogService,
  ) {}

  /** Reads (and lazily initializes) the R2 storage quota status. */
  async getR2StorageStatus(): Promise<QuotaStatus> {
    const limit = this.config.r2.storageLimitBytes;
    const row = await this.prisma.quotaUsage.findUnique({
      where: { resource: R2_STORAGE_RESOURCE },
    });
    const used = row ? Number(row.usedValue) : 0;
    const effectiveLimit = row ? Number(row.limitValue) : limit;
    const ratio = effectiveLimit > 0 ? used / effectiveLimit : 0;
    return {
      resource: R2_STORAGE_RESOURCE,
      used,
      limit: effectiveLimit,
      ratio,
      warn: ratio >= WARN_THRESHOLD,
      suspended: ratio >= SUSPEND_THRESHOLD,
    };
  }

  /** Records the current R2 usage bytes and fires threshold notifications. */
  async setR2Usage(usedBytes: number): Promise<QuotaStatus> {
    const limit = this.config.r2.storageLimitBytes;
    await this.prisma.quotaUsage.upsert({
      where: { resource: R2_STORAGE_RESOURCE },
      update: { usedValue: BigInt(Math.max(0, Math.trunc(usedBytes))) },
      create: {
        resource: R2_STORAGE_RESOURCE,
        usedValue: BigInt(Math.max(0, Math.trunc(usedBytes))),
        limitValue: BigInt(limit),
      },
    });
    const status = await this.getR2StorageStatus();
    await this.maybeWarnAdmin(status);
    return status;
  }

  /**
   * Recomputes R2 usage as the sum of bound image sizes and persists it. Called
   * after an image is confirmed so the quota reflects actual stored bytes.
   */
  async recomputeR2Usage(): Promise<QuotaStatus> {
    const agg = await this.prisma.listingImage.aggregate({
      _sum: { sizeBytes: true },
      where: { status: 'BOUND' },
    });
    return this.setR2Usage(agg._sum.sizeBytes ?? 0);
  }

  /**
   * Guards new presigned uploads: at >= 90% of R2 storage, suspend issuing new
   * upload URLs and notify admin (Req 10.8). Exceeding the limit is a 507 for
   * new large objects (Req 19.9).
   */
  async assertPresignAllowed(): Promise<void> {
    const status = await this.getR2StorageStatus();
    if (status.ratio >= 1) {
      await this.maybeWarnAdmin(status);
      throw AppError.storageQuotaExceeded(
        'Storage quota exceeded; ask an administrator to free space', // Req 19.9
      );
    }
    if (status.suspended) {
      await this.maybeWarnAdmin(status);
      throw AppError.storageQuotaExceeded(
        'Storage is at capacity; new uploads are temporarily suspended', // Req 10.8
      );
    }
  }

  /** Records an admin notification at the warn threshold, throttled to hourly. */
  private async maybeWarnAdmin(status: QuotaStatus): Promise<void> {
    if (!status.warn) return;
    const last = this.lastWarnedAt.get(status.resource) ?? 0;
    if (Date.now() - last < 60 * 60 * 1000) return; // throttle notifications
    this.lastWarnedAt.set(status.resource, Date.now());
    this.logger.warn(`Quota ${status.resource} at ${(status.ratio * 100).toFixed(1)}% of limit`);
    await this.opLog
      .record({
        action: 'QUOTA_WARNING',
        metadata: {
          resource: status.resource,
          used: status.used,
          limit: status.limit,
          ratio: status.ratio,
        },
      })
      .catch(() => undefined); // Req 19.8
  }
}
