import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

const MAX_QUERY_LENGTH = 200; // (Req 14.2)

export interface SearchLogInput {
  searchType: string;
  /** Redacted filter descriptor — must never contain secrets (Req 14.3). */
  filters: Prisma.InputJsonValue;
  /** The user's raw text query, if any (truncated to 200 chars) (Req 14.2). */
  query?: string | null;
  totalResults: number;
  durationMs: number;
  /** The authenticated account id, if any; stored only as a hash (Req 14.1). */
  accountId?: string | null;
}

/**
 * Records anonymized Search_Log events (Req 14.1-14.3). The account id is stored
 * only as a one-way hash; the query is truncated; and no tokens, passwords, chat
 * content, or OAuth credentials are ever written (Req 14.3).
 */
@Injectable()
export class SearchLogService {
  constructor(private readonly prisma: PrismaService) {}

  private hashAccountId(accountId: string): string {
    return createHash('sha256').update(accountId).digest('hex');
  }

  private truncateQuery(query: string | null | undefined): string | null {
    if (!query) {
      return null;
    }
    const trimmed = query.trim();
    return trimmed.length > MAX_QUERY_LENGTH ? trimmed.slice(0, MAX_QUERY_LENGTH) : trimmed;
  }

  /**
   * Writes a Search_Log entry. Best-effort: logging failures must never fail the
   * search request, so callers may ignore rejections.
   */
  async log(input: SearchLogInput): Promise<void> {
    await this.prisma.searchLog.create({
      data: {
        searchType: input.searchType,
        filters: input.filters,
        query: this.truncateQuery(input.query),
        totalResults: input.totalResults,
        durationMs: input.durationMs,
        hashedAccountId: input.accountId ? this.hashAccountId(input.accountId) : null,
      },
    });
  }
}
