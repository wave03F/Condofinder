import { Injectable } from '@nestjs/common';
import { Conversation, ListingStatus, Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import {
  CHAT_PAGE_SIZE_CONFIG,
  PaginatedResult,
  TotalKind,
  decodeCursor,
  encodeCursor,
  resolvePageSize,
} from '../../common/pagination/cursor';
import { PrismaService } from '../../common/prisma/prisma.service';

export const MESSAGE_MAX_LENGTH = 2000; // Req 13.5
const RATE_LIMIT_PER_MIN = 30; // Req 13.14
const RATE_WINDOW_MS = 60_000;

export interface ChatMessageView {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

interface MessageCursor {
  createdAt: string;
  id: string;
  [key: string]: unknown;
}

/**
 * Chat persistence and access rules (Req 13). Transport-agnostic: used by both
 * the WebSocket gateway and the REST history controller. Enforces participant
 * checks (Req 13.4, 13.12), message length (Req 13.5), and a per-account send
 * rate limit (Req 13.14).
 */
@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(m: {
    id: string;
    conversationId: string;
    senderId: string;
    body: string;
    createdAt: Date;
  }): ChatMessageView {
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    };
  }

  /**
   * Starts (or returns the existing) conversation between a user and the agent
   * who owns a listing (Req 13.3). Only a USER may initiate; participants are the
   * user and the listing's agent.
   */
  async startConversation(userId: string, listingId: string): Promise<Conversation> {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.status !== ListingStatus.APPROVED) {
      throw AppError.notFound('Listing not found'); // approved listings are contactable
    }
    if (listing.agentId === userId) {
      throw AppError.unprocessable('You cannot start a conversation about your own listing', {
        listingId: 'owner cannot be the user participant',
      });
    }

    const existing = await this.prisma.conversation.findUnique({
      where: {
        userId_agentId_listingId: { userId, agentId: listing.agentId, listingId },
      },
    });
    if (existing) {
      return existing;
    }
    return this.prisma.conversation.create({
      data: { userId, agentId: listing.agentId, listingId },
    });
  }

  /** Loads a conversation and asserts the account is a participant (Req 13.4, 13.12). */
  async getParticipantConversationOrThrow(
    conversationId: string,
    accountId: string,
  ): Promise<Conversation> {
    const conv = await this.prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv) {
      throw AppError.notFound('Conversation not found');
    }
    if (conv.userId !== accountId && conv.agentId !== accountId) {
      throw AppError.forbidden('You are not a participant in this conversation'); // Req 13.12
    }
    return conv;
  }

  private assertMessageBody(body: string): void {
    if (typeof body !== 'string') {
      throw AppError.validation('Validation failed', { body: 'body is required' });
    }
    // Count Unicode code points for UTF-8 length (Req 13.5).
    const length = [...body].length;
    if (length < 1 || length > MESSAGE_MAX_LENGTH) {
      throw AppError.validation('Validation failed', {
        body: `body must be between 1 and ${MESSAGE_MAX_LENGTH} characters`,
      });
    }
  }

  /**
   * Enforces the 30-messages/min/account send rate limit (Req 13.14, 13.15).
   *
   * Trade-off: this counts recent rows in the DB on every send (one COUNT per
   * message) instead of keeping an in-memory/Redis counter. That is acceptable
   * for a single-instance demo and keeps the limiter correct without extra
   * infrastructure (the same "runs without Redis" approach as
   * LoginThrottleService). For a horizontally-scaled deployment this should move
   * to a shared counter (e.g. Redis) to avoid a DB round-trip per message.
   */
  private async assertRateLimit(accountId: string): Promise<void> {
    const since = new Date(Date.now() - RATE_WINDOW_MS);
    const recent = await this.prisma.chatMessage.count({
      where: { senderId: accountId, createdAt: { gte: since } },
    });
    if (recent >= RATE_LIMIT_PER_MIN) {
      // Retry after the window from the oldest message in the window.
      throw AppError.rateLimited(60, 'Message rate limit exceeded'); // Req 13.15
    }
  }

  /**
   * Persists a message after validating participant membership, body, and rate
   * limit — persistence happens before the gateway emits any events (Req 13.6).
   * Returns the stored message with server id and timestamp (Req 13.7).
   */
  async sendMessage(
    conversationId: string,
    senderId: string,
    body: string,
  ): Promise<ChatMessageView> {
    await this.getParticipantConversationOrThrow(conversationId, senderId); // Req 13.4
    this.assertMessageBody(body); // Req 13.5
    await this.assertRateLimit(senderId); // Req 13.14

    const message = await this.prisma.chatMessage.create({
      data: { conversationId, senderId, body },
    });
    return this.serialize(message);
  }

  /** Returns conversation history newest-first with cursor pagination (Req 13.9). */
  async history(
    conversationId: string,
    accountId: string,
    cursor: string | undefined,
    pageSize?: number,
  ): Promise<PaginatedResult<ChatMessageView>> {
    await this.getParticipantConversationOrThrow(conversationId, accountId);
    const size = resolvePageSize(pageSize, CHAT_PAGE_SIZE_CONFIG); // 50/100 (Req 13.9)

    let cursorFilter: Prisma.ChatMessageWhereInput | undefined;
    if (cursor) {
      const c = decodeCursor<MessageCursor>(cursor);
      cursorFilter = {
        OR: [
          { createdAt: { lt: new Date(c.createdAt) } },
          { AND: [{ createdAt: new Date(c.createdAt) }, { id: { gt: c.id } }] },
        ],
      };
    }
    const where: Prisma.ChatMessageWhereInput = cursorFilter
      ? { AND: [{ conversationId }, cursorFilter] }
      : { conversationId };

    const rows = await this.prisma.chatMessage.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: size + 1,
    });
    const total = await this.prisma.chatMessage.count({ where: { conversationId } });

    const hasNext = rows.length > size;
    const page = hasNext ? rows.slice(0, size) : rows;
    const nextCursor =
      hasNext && page.length > 0
        ? encodeCursor({
            createdAt: page[page.length - 1].createdAt.toISOString(),
            id: page[page.length - 1].id,
          } satisfies MessageCursor)
        : null;

    return {
      items: page.map((m) => this.serialize(m)),
      pageSize: size,
      nextCursor,
      total,
      totalKind: TotalKind.Exact,
    };
  }

  /** Returns messages newer than a given message id, oldest-first (Req 13.8). */
  async messagesAfter(
    conversationId: string,
    accountId: string,
    afterMessageId: string | null,
  ): Promise<ChatMessageView[]> {
    await this.getParticipantConversationOrThrow(conversationId, accountId);

    let where: Prisma.ChatMessageWhereInput = { conversationId };
    if (afterMessageId) {
      const anchor = await this.prisma.chatMessage.findUnique({ where: { id: afterMessageId } });
      if (anchor && anchor.conversationId === conversationId) {
        where = {
          conversationId,
          OR: [
            { createdAt: { gt: anchor.createdAt } },
            { AND: [{ createdAt: anchor.createdAt }, { id: { gt: anchor.id } }] },
          ],
        };
      }
    }

    const rows = await this.prisma.chatMessage.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 500,
    });
    return rows.map((m) => this.serialize(m));
  }

  /** Records a read receipt for a participant (Req 13.11). */
  async markRead(conversationId: string, accountId: string): Promise<void> {
    await this.getParticipantConversationOrThrow(conversationId, accountId);
    await this.prisma.chatRead.upsert({
      where: { conversationId_participantId: { conversationId, participantId: accountId } },
      update: { lastReadAt: new Date() },
      create: { conversationId, participantId: accountId, lastReadAt: new Date() },
    });
  }
}
