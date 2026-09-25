import { Injectable } from '@nestjs/common';
import { AccountStatus, Prisma, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { OperationalLogService } from '../../common/logging/operational-log.service';
import {
  DEFAULT_PAGE_SIZE_CONFIG,
  PaginatedResult,
  TotalKind,
  decodeCursor,
  encodeCursor,
  resolvePageSize,
} from '../../common/pagination/cursor';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TokenService } from '../auth/token.service';
import {
  ListAccountsQueryDto,
  ListListingsQueryDto,
  StatsQueryDto,
  TrendGroup,
  TrendsQueryDto,
} from './dto/admin.dto';

const MAX_TREND_DAYS = 366; // Req 15.6

interface CreatedCursor {
  createdAt: string;
  id: string;
  [key: string]: unknown;
}

/**
 * Admin operations (Req 15): account/listing management, suspend/restore, role
 * changes, dashboard statistics, and trends. Every mutating action is recorded
 * to the Operational_Log (Req 15.7).
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly opLog: OperationalLogService,
  ) {}

  private parseDate(value: string | undefined): Date | undefined {
    if (!value) return undefined;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      throw AppError.validation('Validation failed', { date: `invalid date: ${value}` });
    }
    return d;
  }

  // ── Account listing (Req 15.1, 15.8) ───────────────────────

  async listAccounts(dto: ListAccountsQueryDto): Promise<PaginatedResult<unknown>> {
    const size = resolvePageSize(dto.pageSize, DEFAULT_PAGE_SIZE_CONFIG);
    const createdFrom = this.parseDate(dto.createdFrom);
    const createdTo = this.parseDate(dto.createdTo);

    const filters: Prisma.AccountWhereInput = {
      ...(dto.role && { role: dto.role }),
      ...(dto.status && { status: dto.status }),
      ...(dto.email && { emailLower: { contains: dto.email.toLowerCase() } }),
      ...((createdFrom || createdTo) && {
        createdAt: {
          ...(createdFrom && { gte: createdFrom }),
          ...(createdTo && { lte: createdTo }),
        },
      }),
    };

    const where = this.withCreatedCursor(filters, dto.cursor);
    const rows = await this.prisma.account.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: size + 1,
      select: { id: true, email: true, role: true, status: true, createdAt: true },
    });
    const total = await this.prisma.account.count({ where: filters });

    return this.assemblePage(rows, size, total, (r) => ({
      id: r.id,
      email: r.email,
      role: r.role,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  // ── Listing listing (Req 15.2, 15.8) ───────────────────────

  async listListings(dto: ListListingsQueryDto): Promise<PaginatedResult<unknown>> {
    const size = resolvePageSize(dto.pageSize, DEFAULT_PAGE_SIZE_CONFIG);
    const createdFrom = this.parseDate(dto.createdFrom);
    const createdTo = this.parseDate(dto.createdTo);
    const updatedFrom = this.parseDate(dto.updatedFrom);
    const updatedTo = this.parseDate(dto.updatedTo);

    const filters: Prisma.ListingWhereInput = {
      ...(dto.status && { status: dto.status }),
      ...(dto.ownerId && { agentId: dto.ownerId }),
      ...((createdFrom || createdTo) && {
        createdAt: {
          ...(createdFrom && { gte: createdFrom }),
          ...(createdTo && { lte: createdTo }),
        },
      }),
      ...((updatedFrom || updatedTo) && {
        updatedAt: {
          ...(updatedFrom && { gte: updatedFrom }),
          ...(updatedTo && { lte: updatedTo }),
        },
      }),
    };

    const where = this.withCreatedCursor(filters, dto.cursor) as Prisma.ListingWhereInput;
    const rows = await this.prisma.listing.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: size + 1,
      select: {
        id: true,
        title: true,
        status: true,
        agentId: true,
        price: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const total = await this.prisma.listing.count({ where: filters });

    return this.assemblePage(rows, size, total, (r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      ownerId: r.agentId,
      price: r.price,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  private withCreatedCursor<T extends { AND?: unknown }>(filters: T, cursor?: string): T {
    if (!cursor) return filters;
    const c = decodeCursor<CreatedCursor>(cursor);
    const cursorFilter = {
      OR: [
        { createdAt: { lt: new Date(c.createdAt) } },
        { AND: [{ createdAt: new Date(c.createdAt) }, { id: { gt: c.id } }] },
      ],
    };
    return { AND: [filters, cursorFilter] } as unknown as T;
  }

  private assemblePage<T extends { id: string; createdAt: Date }, V>(
    rows: T[],
    size: number,
    total: number,
    map: (row: T) => V,
  ): PaginatedResult<V> {
    const hasNext = rows.length > size;
    const page = hasNext ? rows.slice(0, size) : rows;
    const nextCursor =
      hasNext && page.length > 0
        ? encodeCursor({
            createdAt: page[page.length - 1].createdAt.toISOString(),
            id: page[page.length - 1].id,
          } satisfies CreatedCursor)
        : null;
    return { items: page.map(map), pageSize: size, nextCursor, total, totalKind: TotalKind.Exact };
  }

  // ── Suspend / restore (Req 15.3, 15.4) ─────────────────────

  /** Suspends an account: block new tokens + revoke families within 60s (Req 15.3). */
  async suspend(adminId: string, targetId: string): Promise<void> {
    const target = await this.prisma.account.findUnique({ where: { id: targetId } });
    if (!target) throw AppError.notFound('Account not found');

    await this.prisma.account.update({
      where: { id: targetId },
      data: { status: AccountStatus.SUSPENDED, tokenVersion: { increment: 1 } },
    });
    await this.tokens.revokeAllForAccount(targetId); // Req 15.3, 3.5
    await this.opLog.record({ actorId: adminId, targetId, action: 'ACCOUNT_SUSPEND' }); // Req 15.7
  }

  /** Restores a suspended account (does not restore revoked token families) (Req 15.4). */
  async restore(adminId: string, targetId: string): Promise<void> {
    const target = await this.prisma.account.findUnique({ where: { id: targetId } });
    if (!target) throw AppError.notFound('Account not found');

    await this.prisma.account.update({
      where: { id: targetId },
      data: { status: AccountStatus.ACTIVE },
    });
    await this.opLog.record({ actorId: adminId, targetId, action: 'ACCOUNT_RESTORE' }); // Req 15.7
  }

  /** Changes a role, protecting the last active admin (Req 5.7, 15.9). */
  async changeRole(adminId: string, targetId: string, newRole: Role): Promise<void> {
    const target = await this.prisma.account.findUnique({ where: { id: targetId } });
    if (!target) throw AppError.notFound('Account not found');

    if (target.role === Role.ADMIN && newRole !== Role.ADMIN) {
      const activeAdmins = await this.prisma.account.count({
        where: { role: Role.ADMIN, status: AccountStatus.ACTIVE },
      });
      if (activeAdmins <= 1) {
        throw AppError.conflict('Cannot demote the last active admin'); // Req 15.9
      }
    }

    const oldRole = target.role;
    await this.prisma.account.update({ where: { id: targetId }, data: { role: newRole } });
    await this.opLog.recordRoleChange(adminId, targetId, oldRole, newRole); // Req 5.7, 15.7
  }

  // ── Dashboard stats (Req 15.5) ─────────────────────────────

  async stats(dto: StatsQueryDto) {
    const from = this.parseDate(dto.from);
    const to = this.parseDate(dto.to);
    const dateRange = from || to ? { gte: from, lte: to } : undefined;

    const [accountsByRole, listingsByStatus, favorites, comparisons, conversations, searches] =
      await Promise.all([
        this.prisma.account.groupBy({ by: ['role'], _count: true }),
        this.prisma.listing.groupBy({ by: ['status'], _count: true }),
        this.prisma.favorite.count(),
        this.prisma.comparisonList.count(),
        this.prisma.conversation.count(),
        this.prisma.searchLog.count(dateRange ? { where: { createdAt: dateRange } } : undefined),
      ]);

    return {
      accountsByRole: Object.fromEntries(accountsByRole.map((r) => [r.role, r._count])),
      listingsByStatus: Object.fromEntries(listingsByStatus.map((r) => [r.status, r._count])),
      favorites,
      comparisons,
      conversations,
      searches,
    };
  }

  // ── Trends (Req 15.6) ──────────────────────────────────────

  async trends(dto: TrendsQueryDto) {
    const from = this.parseDate(dto.from);
    const to = this.parseDate(dto.to);
    if (!from || !to) {
      throw AppError.validation('Validation failed', { range: 'from and to are required' });
    }
    const days = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
    if (days < 0 || days > MAX_TREND_DAYS) {
      throw AppError.validation('Validation failed', {
        range: `range must be between 0 and ${MAX_TREND_DAYS} days`,
      }); // Req 15.6
    }

    const group = dto.group ?? TrendGroup.Daily;
    const trunc =
      group === TrendGroup.Monthly ? 'month' : group === TrendGroup.Weekly ? 'week' : 'day';

    // Parameterized date_trunc aggregation over search logs.
    const rows = await this.prisma.$queryRaw<{ bucket: Date; count: bigint }[]>(Prisma.sql`
      SELECT date_trunc(${trunc}, "createdAt") AS bucket, COUNT(*)::bigint AS count
      FROM "SearchLog"
      WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
      GROUP BY bucket
      ORDER BY bucket ASC
    `);

    return {
      group,
      buckets: rows.map((r) => ({ bucket: r.bucket.toISOString(), count: Number(r.count) })),
    };
  }

  // ── Export (Req 14.9) ──────────────────────────────────────

  /** Exports aggregated search stats with no PII (Req 14.9). */
  async exportSearchStats(dto: StatsQueryDto) {
    const from = this.parseDate(dto.from);
    const to = this.parseDate(dto.to);
    const where: Prisma.SearchLogWhereInput =
      from || to ? { createdAt: { gte: from, lte: to } } : {};

    const byType = await this.prisma.searchLog.groupBy({
      by: ['searchType'],
      _count: true,
      _avg: { durationMs: true, totalResults: true },
      where,
    });

    // Only aggregates; never emails, OAuth names, chat content, or tokens (Req 14.9).
    return {
      byType: byType.map((r) => ({
        searchType: r.searchType,
        count: r._count,
        avgDurationMs: r._avg.durationMs,
        avgTotalResults: r._avg.totalResults,
      })),
    };
  }
}
