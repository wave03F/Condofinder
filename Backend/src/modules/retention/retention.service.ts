import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AccountStatus, ImageStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OBJECT_STORAGE, ObjectStorage } from '../images/storage/object-storage';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_LOG_DAYS = 180; // Req 14.4
const CHAT_MESSAGE_DAYS = 365; // Req 14.5
const OPERATIONAL_LOG_DAYS = 30; // Req 14.6
const IP_DATA_DAYS = 30; // Req 17.9
const ORPHAN_IMAGE_HOURS = 24; // Req 10.7
const ACCOUNT_DELETION_DAYS = 30; // Req 14.7

export interface RetentionReport {
  searchLogsDeleted: number;
  chatMessagesAnonymized: number;
  operationalLogsDeleted: number;
  ipRecordsDeleted: number;
  orphansQueued: number;
  objectsDeleted: number;
  accountsAnonymized: number;
}

/**
 * Scheduled data retention and cleanup (Req 14.4-14.8, 10.6-10.7, 17.9). Runs
 * daily via @Cron; each step is also individually callable for tests. All
 * deletions are idempotent and safe to re-run.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  private cutoff(days: number): Date {
    return new Date(Date.now() - days * DAY_MS);
  }

  /** Deletes Search_Log entries older than 180 days (Req 14.4). */
  async purgeSearchLogs(): Promise<number> {
    const res = await this.prisma.searchLog.deleteMany({
      where: { createdAt: { lt: this.cutoff(SEARCH_LOG_DAYS) } },
    });
    return res.count;
  }

  /**
   * Anonymizes Chat_Messages older than 365 days by clearing the body and sender
   * (Req 14.5). Anonymization is preferred over deletion so conversation history
   * structure is retained.
   */
  async anonymizeOldChatMessages(): Promise<number> {
    const res = await this.prisma.chatMessage.updateMany({
      where: { createdAt: { lt: this.cutoff(CHAT_MESSAGE_DAYS) }, body: { not: '' } },
      data: { body: '', senderId: 'anonymized' },
    });
    return res.count;
  }

  /** Deletes Operational_Log entries older than 30 days (Req 14.6). */
  async purgeOperationalLogs(): Promise<number> {
    const res = await this.prisma.operationalLog.deleteMany({
      where: { createdAt: { lt: this.cutoff(OPERATIONAL_LOG_DAYS) } },
    });
    return res.count;
  }

  /** Deletes IP-bearing login attempt records older than 30 days (Req 17.9). */
  async purgeIpData(): Promise<number> {
    const res = await this.prisma.loginAttempt.deleteMany({
      where: { createdAt: { lt: this.cutoff(IP_DATA_DAYS) } },
    });
    return res.count;
  }

  /** Queues orphaned (unbound) images older than 24h for deletion (Req 10.7). */
  async queueOrphanImages(): Promise<number> {
    const cutoff = new Date(Date.now() - ORPHAN_IMAGE_HOURS * 60 * 60 * 1000);
    const res = await this.prisma.listingImage.updateMany({
      where: { status: ImageStatus.PENDING, listingId: null, createdAt: { lt: cutoff } },
      data: { status: ImageStatus.DELETE_QUEUED },
    });
    // Also queue images still pending but unbound past the window (defensive).
    const res2 = await this.prisma.listingImage.updateMany({
      where: { status: ImageStatus.PENDING, createdAt: { lt: cutoff }, boundAt: null },
      data: { status: ImageStatus.DELETE_QUEUED },
    });
    return res.count + res2.count;
  }

  /** Deletes queued objects from storage and removes their rows (Req 10.6). */
  async processImageDeletions(limit = 500): Promise<number> {
    const queued = await this.prisma.listingImage.findMany({
      where: { status: ImageStatus.DELETE_QUEUED },
      take: limit,
    });
    let deleted = 0;
    for (const img of queued) {
      try {
        await this.storage.deleteObject(img.objectKey);
      } catch (err) {
        this.logger.warn(`Failed to delete object ${img.objectKey}: ${(err as Error).message}`);
        // Leave queued for a later run.
        continue;
      }
      await this.prisma.listingImage.delete({ where: { id: img.id } });
      deleted++;
    }
    return deleted;
  }

  /**
   * Anonymizes PII for accounts whose deletion was requested and are past the
   * 30-day window (Req 14.7). Security-relevant records are kept separately from
   * PII (Req 14.8).
   */
  async anonymizeDeletedAccounts(): Promise<number> {
    const accounts = await this.prisma.account.findMany({
      where: {
        status: AccountStatus.DELETION_PENDING,
        updatedAt: { lt: this.cutoff(ACCOUNT_DELETION_DAYS) },
      },
    });
    let count = 0;
    for (const acc of accounts) {
      await this.prisma.$transaction([
        this.prisma.linkedIdentity.deleteMany({ where: { accountId: acc.id } }),
        this.prisma.account.update({
          where: { id: acc.id },
          data: {
            email: `deleted+${acc.id}@example.invalid`,
            emailLower: `deleted+${acc.id}@example.invalid`,
            passwordHash: null,
            tokenVersion: { increment: 1 },
          },
        }),
      ]);
      count++;
    }
    return count;
  }

  /** Runs the full retention cycle. Exposed for tests and the daily cron. */
  async runAll(): Promise<RetentionReport> {
    const report: RetentionReport = {
      searchLogsDeleted: await this.purgeSearchLogs(),
      chatMessagesAnonymized: await this.anonymizeOldChatMessages(),
      operationalLogsDeleted: await this.purgeOperationalLogs(),
      ipRecordsDeleted: await this.purgeIpData(),
      orphansQueued: await this.queueOrphanImages(),
      objectsDeleted: await this.processImageDeletions(),
      accountsAnonymized: await this.anonymizeDeletedAccounts(),
    };
    this.logger.log(`Retention cycle complete: ${JSON.stringify(report)}`);
    return report;
  }

  /** Daily retention job (Req 14.4-14.8, 10.6-10.7, 17.9). */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async scheduledCleanup(): Promise<void> {
    await this.runAll().catch((err) =>
      this.logger.error(`Retention cycle failed: ${(err as Error).message}`),
    );
  }
}
