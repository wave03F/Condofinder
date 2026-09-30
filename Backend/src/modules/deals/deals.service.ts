import { Injectable } from '@nestjs/common';
import { DealStatus } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface DealView {
  id: string;
  conversationId: string;
  userId: string;
  agentId: string;
  listingId: string | null;
  status: DealStatus;
  completedAt: string | null;
  createdAt: string;
  reviewed: boolean;
}

export interface AgentRatingSummary {
  agentId: string;
  average: number | null; // null when there are no reviews
  count: number;
}

export interface AgentReviewView {
  id: string;
  rating: number;
  comment: string | null;
  reviewerId: string;
  createdAt: string;
}

/**
 * Deals & agent reviews (phase 2). A deal grows out of an existing conversation:
 * the agent proposes closing the sale, the user confirms, and only then may the
 * user (never the agent) review the agent. Two-party confirmation + "user only"
 * reviewing prevents agents from fabricating deals to farm ratings.
 */
@Injectable()
export class DealsService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(d: {
    id: string;
    conversationId: string;
    userId: string;
    agentId: string;
    listingId: string | null;
    status: DealStatus;
    completedAt: Date | null;
    createdAt: Date;
    review?: { id: string } | null;
  }): DealView {
    return {
      id: d.id,
      conversationId: d.conversationId,
      userId: d.userId,
      agentId: d.agentId,
      listingId: d.listingId,
      status: d.status,
      completedAt: d.completedAt ? d.completedAt.toISOString() : null,
      createdAt: d.createdAt.toISOString(),
      reviewed: !!d.review,
    };
  }

  /**
   * Agent proposes closing the deal for a conversation they are the agent of.
   * Idempotent-ish: if a non-cancelled deal already exists it is returned.
   */
  async propose(conversationId: string, agentId: string): Promise<DealView> {
    const convo = await this.prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!convo) throw AppError.notFound('Conversation not found');
    if (convo.agentId !== agentId) {
      // Only the agent participant can propose closing the deal.
      throw AppError.notFound('Conversation not found');
    }

    const existing = await this.prisma.deal.findUnique({
      where: { conversationId },
      include: { review: { select: { id: true } } },
    });
    if (existing && existing.status !== DealStatus.CANCELLED) {
      return this.serialize(existing);
    }

    if (existing) {
      // Re-open a previously cancelled deal.
      const updated = await this.prisma.deal.update({
        where: { conversationId },
        data: {
          status: DealStatus.PENDING_CONFIRMATION,
          completedAt: null,
          agentId: convo.agentId,
          userId: convo.userId,
          listingId: convo.listingId,
        },
        include: { review: { select: { id: true } } },
      });
      return this.serialize(updated);
    }

    const created = await this.prisma.deal.create({
      data: {
        conversationId,
        userId: convo.userId,
        agentId: convo.agentId,
        listingId: convo.listingId,
        status: DealStatus.PENDING_CONFIRMATION,
      },
      include: { review: { select: { id: true } } },
    });
    return this.serialize(created);
  }

  /** The user confirms the deal is done → COMPLETED (unlocks reviewing). */
  async confirm(dealId: string, userId: string): Promise<DealView> {
    const deal = await this.loadForParticipant(dealId, userId);
    if (deal.userId !== userId) {
      // Only the buyer/renter may confirm completion.
      throw AppError.unprocessable('Only the user can confirm the deal', {
        deal: 'not the user participant',
      });
    }
    if (deal.status === DealStatus.COMPLETED) {
      return this.serialize(deal); // idempotent
    }
    if (deal.status !== DealStatus.PENDING_CONFIRMATION) {
      throw AppError.unprocessable('Deal is not awaiting confirmation', {
        status: `unexpected status ${deal.status}`,
      });
    }
    const updated = await this.prisma.deal.update({
      where: { id: dealId },
      data: { status: DealStatus.COMPLETED, completedAt: new Date() },
      include: { review: { select: { id: true } } },
    });
    return this.serialize(updated);
  }

  /** Either participant may cancel a deal that is still pending. */
  async cancel(dealId: string, accountId: string): Promise<DealView> {
    const deal = await this.loadForParticipant(dealId, accountId);
    if (deal.status === DealStatus.COMPLETED) {
      throw AppError.unprocessable('A completed deal cannot be cancelled', {
        status: 'already completed',
      });
    }
    const updated = await this.prisma.deal.update({
      where: { id: dealId },
      data: { status: DealStatus.CANCELLED },
      include: { review: { select: { id: true } } },
    });
    return this.serialize(updated);
  }

  /**
   * The user reviews the agent. Allowed only when the deal is COMPLETED, the
   * caller is the deal's user (never the agent), and no review exists yet.
   */
  async review(
    dealId: string,
    reviewerId: string,
    rating: number,
    comment?: string,
  ): Promise<AgentReviewView> {
    const deal = await this.loadForParticipant(dealId, reviewerId);

    if (deal.userId !== reviewerId) {
      // Agents (and anyone else) cannot review; only the deal's user can.
      throw AppError.unprocessable('Only the user in the deal can review the agent', {
        deal: 'not the user participant',
      });
    }
    if (deal.status !== DealStatus.COMPLETED) {
      throw AppError.unprocessable('You can only review after the deal is completed', {
        status: `deal is ${deal.status}`,
      });
    }
    // Defensive: never allow a self-review even if data were inconsistent.
    if (deal.agentId === reviewerId) {
      throw AppError.unprocessable('You cannot review yourself', { deal: 'self-review' });
    }

    const existing = await this.prisma.agentReview.findUnique({ where: { dealId } });
    if (existing) {
      throw AppError.conflict('This deal has already been reviewed');
    }

    const review = await this.prisma.agentReview.create({
      data: {
        dealId,
        agentId: deal.agentId,
        reviewerId,
        rating,
        comment: comment?.trim() ? comment.trim() : null,
      },
    });
    return {
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      reviewerId: review.reviewerId,
      createdAt: review.createdAt.toISOString(),
    };
  }

  /** Returns the deal for a conversation (participant-scoped), or null. */
  async getForConversation(conversationId: string, accountId: string): Promise<DealView | null> {
    const convo = await this.prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!convo) throw AppError.notFound('Conversation not found');
    if (convo.userId !== accountId && convo.agentId !== accountId) {
      throw AppError.notFound('Conversation not found');
    }
    const deal = await this.prisma.deal.findUnique({
      where: { conversationId },
      include: { review: { select: { id: true } } },
    });
    return deal ? this.serialize(deal) : null;
  }

  /** Aggregate rating for an agent (public). */
  async getAgentRating(agentId: string): Promise<AgentRatingSummary> {
    const agg = await this.prisma.agentReview.aggregate({
      where: { agentId },
      _avg: { rating: true },
      _count: { _all: true },
    });
    const count = agg._count._all;
    return {
      agentId,
      average: count > 0 && agg._avg.rating != null ? Math.round(agg._avg.rating * 100) / 100 : null,
      count,
    };
  }

  /** Recent reviews for an agent (public). */
  async listAgentReviews(agentId: string, limit = 20): Promise<AgentReviewView[]> {
    const rows = await this.prisma.agentReview.findMany({
      where: { agentId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 50),
    });
    return rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      reviewerId: r.reviewerId,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** Loads a deal and ensures the caller is a participant, else 404. */
  private async loadForParticipant(dealId: string, accountId: string) {
    const deal = await this.prisma.deal.findUnique({
      where: { id: dealId },
      include: { review: { select: { id: true } } },
    });
    if (!deal || (deal.userId !== accountId && deal.agentId !== accountId)) {
      throw AppError.notFound('Deal not found');
    }
    return deal;
  }
}
