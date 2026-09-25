import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ValueScoreInput, ValueScoreService } from './value-score.service';

const MAX_LISTS_PER_USER = 10; // Req 12.2
const MAX_MEMBERS_PER_LIST = 4; // Req 12.3

const listingInclude = {
  images: true,
  amenities: { include: { amenity: true } },
} satisfies Prisma.ListingInclude;

/**
 * Comparison lists with deterministic Value_Score (Req 12). Lists are
 * user-scoped (Req 5.2). Value_Score is recomputed on every read so it always
 * reflects current listing data (Req 12.11).
 */
@Injectable()
export class ComparisonService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly valueScore: ValueScoreService,
  ) {}

  /** Creates a comparison list (Req 12.1), enforcing the per-user cap (Req 12.2). */
  async create(userId: string, name: string) {
    const count = await this.prisma.comparisonList.count({ where: { userId } });
    if (count >= MAX_LISTS_PER_USER) {
      throw AppError.unprocessable(
        `A user may have at most ${MAX_LISTS_PER_USER} comparison lists`,
        {
          comparisonList: 'limit reached',
        },
      );
    }
    const list = await this.prisma.comparisonList.create({ data: { userId, name } });
    return { id: list.id, name: list.name, createdAt: list.createdAt.toISOString() };
  }

  private async getOwnedListOrThrow(listId: string, userId: string) {
    const list = await this.prisma.comparisonList.findUnique({ where: { id: listId } });
    if (!list || list.userId !== userId) {
      throw AppError.notFound('Comparison list not found'); // Req 5.2, 16.5
    }
    return list;
  }

  /** Adds a member listing; idempotent and capped at 4 (Req 12.3, 12.4). */
  async addMember(listId: string, userId: string, listingId: string) {
    await this.getOwnedListOrThrow(listId, userId);

    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) {
      throw AppError.notFound('Listing not found');
    }

    const existing = await this.prisma.comparisonMember.findUnique({
      where: { comparisonListId_listingId: { comparisonListId: listId, listingId } },
    });
    if (existing) {
      return { added: false }; // idempotent (Req 12.4)
    }

    const memberCount = await this.prisma.comparisonMember.count({
      where: { comparisonListId: listId },
    });
    if (memberCount >= MAX_MEMBERS_PER_LIST) {
      throw AppError.unprocessable(
        `A comparison list may have at most ${MAX_MEMBERS_PER_LIST} listings`,
        {
          members: 'limit reached',
        },
      );
    }

    await this.prisma.comparisonMember.create({ data: { comparisonListId: listId, listingId } });
    return { added: true };
  }

  /** Removes a member listing from an owned list. */
  async removeMember(listId: string, userId: string, listingId: string): Promise<void> {
    await this.getOwnedListOrThrow(listId, userId);
    const res = await this.prisma.comparisonMember.deleteMany({
      where: { comparisonListId: listId, listingId },
    });
    if (res.count === 0) {
      throw AppError.notFound('Member not found');
    }
  }

  /** Lists the user's comparison lists (Req 5.2). */
  async listForUser(userId: string) {
    const lists = await this.prisma.comparisonList.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: { _count: { select: { members: true } } },
    });
    return {
      items: lists.map((l) => ({
        id: l.id,
        name: l.name,
        memberCount: l._count.members,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Reads a comparison list with per-member metrics and a freshly computed
   * Value_Score (Req 12.5, 12.8, 12.11).
   */
  async read(listId: string, userId: string) {
    const list = await this.getOwnedListOrThrow(listId, userId);

    const members = await this.prisma.comparisonMember.findMany({
      where: { comparisonListId: listId },
      orderBy: { createdAt: 'asc' },
    });
    const listingIds = members.map((m) => m.listingId);

    const listings = await this.prisma.listing.findMany({
      where: { id: { in: listingIds } },
      include: listingInclude,
    });
    const listingMap = new Map(listings.map((l) => [l.id, l]));

    // Nearest transit distance per listing (meters), via PostGIS (Req 12.5).
    const transit = await this.nearestTransitDistances(listingIds);

    const items = members.map((m) => {
      const listing = listingMap.get(m.listingId);
      if (!listing) {
        return { listingId: m.listingId, available: false as const };
      }
      const areaSqm = Number(listing.areaSqm);
      const amenityCount = listing.amenities.length;
      const transitDistanceM = transit.get(listing.id) ?? null;

      // Completeness signals present (Req 12.6 completeness component).
      const completenessPresent = [
        !!listing.title?.trim(),
        listing.price !== null && listing.price !== undefined,
        areaSqm > 0,
        !!listing.address?.trim(),
        listing.latitude !== null && listing.longitude !== null,
        listing.images.some((i) => i.status === 'BOUND'),
      ].filter(Boolean).length;

      const input: ValueScoreInput = {
        price: listing.price,
        areaSqm,
        amenityCount,
        transitDistanceM,
        completenessPresent,
      };
      const valueScore = this.valueScore.compute(input); // recompute on-read (Req 12.11)

      return {
        listingId: listing.id,
        available: true as const,
        title: listing.title,
        price: listing.price,
        pricePerSqm: listing.pricePerSqm,
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        areaSqm,
        amenityCodes: listing.amenities.map((a) => a.amenity.code),
        transitDistanceM,
        valueScore, // includes subScores, weights, formulaVersion, inputs (Req 12.8)
      };
    });

    return {
      id: list.id,
      name: list.name,
      createdAt: list.createdAt.toISOString(),
      members: items,
    };
  }

  /**
   * Computes nearest transit station distance (meters) for a set of listings via
   * a single parameterized PostGIS query (Req 1.4, 1.5).
   */
  private async nearestTransitDistances(listingIds: string[]): Promise<Map<string, number>> {
    if (listingIds.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.$queryRaw<{ id: string; d: number | null }[]>(Prisma.sql`
      SELECT
        l.id,
        (
          SELECT ST_Distance(l.location, s.location)
          FROM "TransitStation" s
          WHERE s.location IS NOT NULL
          ORDER BY l.location <-> s.location
          LIMIT 1
        ) AS d
      FROM "Listing" l
      WHERE l.id IN (${Prisma.join(listingIds)})
        AND l.location IS NOT NULL
    `);
    const map = new Map<string, number>();
    for (const r of rows) {
      if (r.d !== null) {
        map.set(r.id, Number(r.d));
      }
    }
    return map;
  }
}
