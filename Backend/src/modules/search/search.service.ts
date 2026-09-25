import { Injectable } from '@nestjs/common';
import { ListingStatus, Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { SearchLogService } from '../../common/logging/search-log.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  DEFAULT_PAGE_SIZE_CONFIG,
  PaginatedResult,
  TotalKind,
  decodeCursor,
  encodeCursor,
  resolvePageSize,
} from '../../common/pagination/cursor';
import { serializeListingPublic } from '../listings/listing.serializer';
import { AmenityMatchMode, SearchListingsQueryDto, SearchSort } from './dto/search.dto';

const listingInclude = {
  images: true,
  amenities: { include: { amenity: true } },
} satisfies Prisma.ListingInclude;

type SortField = 'updatedAt' | 'price' | 'pricePerSqm';
interface SortSpec {
  field: SortField;
  direction: 'asc' | 'desc';
}
interface CursorPayload {
  v: string | number;
  id: string;
  [key: string]: unknown;
}

/**
 * Manual text search + structured filtering with cursor pagination (Req 7).
 * Uses Prisma (non-spatial) with deterministic text matching — no AI/LLM
 * (Req 7.12, 20.1). Public results are APPROVED only (Req 7.11). Every search is
 * recorded to Search_Log (Req 14).
 */
@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly searchLog: SearchLogService,
  ) {}

  private resolveSort(sort: SearchSort | undefined): SortSpec {
    switch (sort) {
      case SearchSort.PriceAsc:
        return { field: 'price', direction: 'asc' };
      case SearchSort.PriceDesc:
        return { field: 'price', direction: 'desc' };
      case SearchSort.PricePerSqmAsc:
        return { field: 'pricePerSqm', direction: 'asc' };
      case SearchSort.PricePerSqmDesc:
        return { field: 'pricePerSqm', direction: 'desc' };
      case SearchSort.UpdatedDesc:
      default:
        return { field: 'updatedAt', direction: 'desc' }; // Req 7.7
    }
  }

  private validateRanges(dto: SearchListingsQueryDto): void {
    const fieldErrors: Record<string, string> = {};
    if (dto.priceMin !== undefined && dto.priceMax !== undefined && dto.priceMin > dto.priceMax) {
      fieldErrors.priceMin = 'priceMin must not exceed priceMax';
    }
    if (dto.areaMin !== undefined && dto.areaMax !== undefined && dto.areaMin > dto.areaMax) {
      fieldErrors.areaMin = 'areaMin must not exceed areaMax';
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw AppError.validation('Validation failed', fieldErrors); // Req 7.6
    }
  }

  private buildFilterAnd(dto: SearchListingsQueryDto): Prisma.ListingWhereInput[] {
    const and: Prisma.ListingWhereInput[] = [{ status: ListingStatus.APPROVED }]; // Req 7.11

    if (dto.q) {
      const q = dto.q.trim();
      and.push({
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { projectName: { contains: q, mode: 'insensitive' } },
          { district: { contains: q, mode: 'insensitive' } },
          { subdistrict: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      }); // Req 7.1
    }

    if (dto.priceMin !== undefined) and.push({ price: { gte: dto.priceMin } });
    if (dto.priceMax !== undefined) and.push({ price: { lte: dto.priceMax } });
    if (dto.propertyType) and.push({ propertyType: dto.propertyType });
    if (dto.areaMin !== undefined) and.push({ areaSqm: { gte: new Prisma.Decimal(dto.areaMin) } });
    if (dto.areaMax !== undefined) and.push({ areaSqm: { lte: new Prisma.Decimal(dto.areaMax) } });
    if (dto.bedrooms !== undefined) and.push({ bedrooms: dto.bedrooms });
    if (dto.bathrooms !== undefined) and.push({ bathrooms: dto.bathrooms });

    // Amenity ALL/ANY (Req 7.4); all filters combined with AND (Req 7.5).
    if (dto.amenities && dto.amenities.length > 0) {
      const mode = dto.amenityMode ?? AmenityMatchMode.All;
      if (mode === AmenityMatchMode.All) {
        for (const code of dto.amenities) {
          and.push({ amenities: { some: { amenity: { code } } } });
        }
      } else {
        and.push({ amenities: { some: { amenity: { code: { in: dto.amenities } } } } });
      }
    }
    return and;
  }

  private buildOrderBy(sort: SortSpec): Prisma.ListingOrderByWithRelationInput[] {
    return [{ [sort.field]: sort.direction }, { id: 'asc' }];
  }

  private buildCursorWhere(sort: SortSpec, cursor: CursorPayload): Prisma.ListingWhereInput {
    const op = sort.direction === 'asc' ? 'gt' : 'lt';
    const value = sort.field === 'updatedAt' ? new Date(cursor.v as string) : (cursor.v as number);
    return {
      OR: [
        { [sort.field]: { [op]: value } },
        { AND: [{ [sort.field]: value }, { id: { gt: cursor.id } }] },
      ],
    };
  }

  private cursorValueOf(
    sort: SortSpec,
    listing: { updatedAt: Date; price: number; pricePerSqm: number },
  ): string | number {
    if (sort.field === 'updatedAt') return listing.updatedAt.toISOString();
    if (sort.field === 'price') return listing.price;
    return listing.pricePerSqm;
  }

  /**
   * Executes a search and returns a paginated result (Req 7.9, 7.10). Records a
   * Search_Log entry with the hashed account id and redacted filters (Req 14).
   */
  async search(
    dto: SearchListingsQueryDto,
    accountId: string | null,
  ): Promise<PaginatedResult<ReturnType<typeof serializeListingPublic>>> {
    const started = Date.now();
    this.validateRanges(dto);

    const sort = this.resolveSort(dto.sort);
    const pageSize = resolvePageSize(dto.pageSize, DEFAULT_PAGE_SIZE_CONFIG);
    const filterAnd = this.buildFilterAnd(dto);

    const whereAnd = [...filterAnd];
    if (dto.cursor) {
      const payload = decodeCursor<CursorPayload>(dto.cursor);
      whereAnd.push(this.buildCursorWhere(sort, payload));
    }
    const where: Prisma.ListingWhereInput = { AND: whereAnd };

    // Fetch pageSize + 1 to detect a next page; exact total via count (Req 7.10).
    const [rows, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        orderBy: this.buildOrderBy(sort),
        take: pageSize + 1,
        include: listingInclude,
      }),
      this.prisma.listing.count({ where: { AND: filterAnd } }),
    ]);

    const hasNext = rows.length > pageSize;
    const pageRows = hasNext ? rows.slice(0, pageSize) : rows;
    const nextCursor =
      hasNext && pageRows.length > 0
        ? encodeCursor({
            v: this.cursorValueOf(sort, pageRows[pageRows.length - 1]),
            id: pageRows[pageRows.length - 1].id,
          } satisfies CursorPayload)
        : null;

    const items = pageRows.map(serializeListingPublic);

    // Record Search_Log (best-effort) (Req 14).
    await this.searchLog
      .log({
        searchType: 'listing_search',
        filters: this.redactFilters(dto),
        query: dto.q ?? null,
        totalResults: total,
        durationMs: Date.now() - started,
        accountId,
      })
      .catch(() => undefined);

    return { items, pageSize, nextCursor, total, totalKind: TotalKind.Exact };
  }

  /** Produces a redacted, secret-free filter descriptor for logging (Req 14.3). */
  private redactFilters(dto: SearchListingsQueryDto): Prisma.InputJsonValue {
    return {
      hasQuery: !!dto.q,
      priceMin: dto.priceMin ?? null,
      priceMax: dto.priceMax ?? null,
      propertyType: dto.propertyType ?? null,
      areaMin: dto.areaMin ?? null,
      areaMax: dto.areaMax ?? null,
      bedrooms: dto.bedrooms ?? null,
      bathrooms: dto.bathrooms ?? null,
      amenities: dto.amenities ?? [],
      amenityMode: dto.amenityMode ?? null,
      sort: dto.sort ?? null,
    };
  }
}
