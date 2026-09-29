import { Injectable } from '@nestjs/common';
import { ListingStatus, Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import {
  DEFAULT_PAGE_SIZE_CONFIG,
  PaginatedResult,
  TotalKind,
  decodeCursor,
  encodeCursor,
  resolvePageSize,
} from '../../common/pagination/cursor';
import { PrismaService } from '../../common/prisma/prisma.service';
import { serializeListingPublic } from '../listings/listing.serializer';

interface FavoriteCursor {
  createdAt: string;
  id: string;
  [key: string]: unknown;
}

/** A favorite entry — either an available (approved) listing or an unavailable marker. */
export type FavoriteView =
  | {
      favoriteId: string;
      available: true;
      listing: ReturnType<typeof serializeListingPublic>;
      createdAt: string;
    }
  | {
      favoriteId: string;
      available: false; // listing left `approved` (Req 11.5)
      listingId: string;
      createdAt: string;
    };

const listingInclude = {
  images: true,
  amenities: { include: { amenity: true } },
} satisfies Prisma.ListingInclude;

/**
 * Favorites management (Req 11). Favorites are scoped to the owning user
 * (Req 5.2). Adding is idempotent per (user, listing) (Req 11.2, 18.8). Listings
 * that leave `approved` are shown as unavailable without exposing unpublished
 * detail (Req 11.5).
 */
@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Adds a favorite for an approved listing; idempotent (Req 11.1, 11.2). */
  async add(userId: string, listingId: string): Promise<{ favoriteId: string; created: boolean }> {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    // Non-existent or non-approved listings are indistinguishable to the user
    // (Req 11.6, 16.5): both yield 404.
    if (!listing || listing.status !== ListingStatus.APPROVED) {
      throw AppError.notFound('Listing not found');
    }

    const existing = await this.prisma.favorite.findUnique({
      where: { userId_listingId: { userId, listingId } },
    });
    if (existing) {
      return { favoriteId: existing.id, created: false }; // idempotent (Req 11.2)
    }

    const created = await this.prisma.favorite.create({ data: { userId, listingId } });
    return { favoriteId: created.id, created: true };
  }

  /** Returns whether the user has favorited the given listing (O(1) check). */
  async isFavorited(userId: string, listingId: string): Promise<{ favorited: boolean }> {
    const existing = await this.prisma.favorite.findUnique({
      where: { userId_listingId: { userId, listingId } },
      select: { id: true },
    });
    return { favorited: existing !== null };
  }

  /** Removes a favorite; only the owner's favorite is affected (Req 11.3). */
  async remove(userId: string, listingId: string): Promise<void> {
    // deleteMany scoped by userId ensures a user can only delete their own (Req 11.3).
    const result = await this.prisma.favorite.deleteMany({ where: { userId, listingId } });
    if (result.count === 0) {
      throw AppError.notFound('Favorite not found');
    }
  }

  /** Lists the user's favorites with cursor pagination (Req 11.4). */
  async list(
    userId: string,
    cursor: string | undefined,
    pageSize?: number,
  ): Promise<PaginatedResult<FavoriteView>> {
    const size = resolvePageSize(pageSize, DEFAULT_PAGE_SIZE_CONFIG);

    const where: Prisma.FavoriteWhereInput = { userId };
    let cursorFilter: Prisma.FavoriteWhereInput | undefined;
    if (cursor) {
      const c = decodeCursor<FavoriteCursor>(cursor);
      cursorFilter = {
        OR: [
          { createdAt: { lt: new Date(c.createdAt) } },
          { AND: [{ createdAt: new Date(c.createdAt) }, { id: { gt: c.id } }] },
        ],
      };
    }

    const rows = await this.prisma.favorite.findMany({
      where: cursorFilter ? { AND: [where, cursorFilter] } : where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: size + 1,
    });

    const total = await this.prisma.favorite.count({ where });

    const hasNext = rows.length > size;
    const pageRows = hasNext ? rows.slice(0, size) : rows;

    // Fetch the referenced listings in one query.
    const listingIds = pageRows.map((f) => f.listingId);
    const listings = await this.prisma.listing.findMany({
      where: { id: { in: listingIds } },
      include: listingInclude,
    });
    const listingMap = new Map(listings.map((l) => [l.id, l]));

    const items: FavoriteView[] = pageRows.map((fav) => {
      const listing = listingMap.get(fav.listingId);
      if (listing && listing.status === ListingStatus.APPROVED) {
        return {
          favoriteId: fav.id,
          available: true,
          listing: serializeListingPublic(listing),
          createdAt: fav.createdAt.toISOString(),
        };
      }
      // Listing removed or no longer approved -> unavailable marker (Req 11.5).
      return {
        favoriteId: fav.id,
        available: false,
        listingId: fav.listingId,
        createdAt: fav.createdAt.toISOString(),
      };
    });

    const nextCursor =
      hasNext && pageRows.length > 0
        ? encodeCursor({
            createdAt: pageRows[pageRows.length - 1].createdAt.toISOString(),
            id: pageRows[pageRows.length - 1].id,
          } satisfies FavoriteCursor)
        : null;

    return { items, pageSize: size, nextCursor, total, totalKind: TotalKind.Exact };
  }
}
