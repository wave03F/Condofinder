import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** A single operational/audit event (Req 5.7, 15.7). */
export interface OperationalLogEntry {
  actorId?: string | null;
  targetId?: string | null;
  action: string;
  reason?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Shared service for recording operational and audit events (Req 5.7, 15.7).
 * Used by admin actions (role change, suspend, listing moderation) and other
 * security-relevant operations. Never stores secrets or credentials (Req 17.2).
 */
@Injectable()
export class OperationalLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: OperationalLogEntry): Promise<void> {
    await this.prisma.operationalLog.create({
      data: {
        actorId: entry.actorId ?? null,
        targetId: entry.targetId ?? null,
        action: entry.action,
        reason: entry.reason ?? null,
        metadata: entry.metadata,
      },
    });
  }

  /**
   * Convenience helper for role-change audit entries (Req 5.7): records actor,
   * target, old value, new value, and time (createdAt is set automatically).
   */
  async recordRoleChange(
    actorId: string,
    targetId: string,
    oldRole: string,
    newRole: string,
  ): Promise<void> {
    await this.record({
      actorId,
      targetId,
      action: 'ROLE_CHANGE',
      metadata: { oldRole, newRole },
    });
  }
}
