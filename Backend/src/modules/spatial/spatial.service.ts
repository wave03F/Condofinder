import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SearchLogService } from '../../common/logging/search-log.service';
import {
  PaginatedResult,
  TotalKind,
  decodeCursor,
  encodeCursor,
  resolvePageSize,
} from '../../common/pagination/cursor';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NearestTransitSearchDto, RadiusSearchDto, TransitType } from './dto/spatial.dto';

const SPATIAL_PAGE_CONFIG = { defaultPageSize: 20, maxPageSize: 100 }; // Req 8.9

export interface RadiusRow {
  id: string;
  title: string;
  price: number;
  latitude: number;
  longitude: number;
  property_type: string;
  distance_m: number;
}

export interface TransitRow {
  id: string;
  title: string;
  price: number;
  latitude: number;
  longitude: number;
  property_type: string;
  station_id: string;
  station_name: string;
  station_line: string;
  station_type: string;
  transit_distance_m: number;
}

/** A transit station near a specific listing (GET /listings/:id/nearest-transit). */
export interface StationNearRow {
  station_id: string;
  station_name: string;
  station_line: string;
  station_type: string;
  distance_m: number;
}

interface DistanceCursor {
  d: number;
  id: string;
  [key: string]: unknown;
}

/**
 * Spatial queries using raw, parameterized PostGIS SQL (Req 1.4, 1.5, 8, 18).
 * All user inputs are passed as bound parameters via Prisma tagged-template
 * `$queryRaw` — never interpolated into the SQL text.
 */
@Injectable()
export class SpatialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly searchLog: SearchLogService,
  ) {}

  /**
   * Radius search: approved listings within a geodesic radius of a point,
   * ordered by distance then id, with distance in meters (Req 8.1-8.3, 8.7).
   */
  async radiusSearch(
    dto: RadiusSearchDto,
    accountId: string | null,
  ): Promise<PaginatedResult<Omit<RadiusRow, never>>> {
    const started = Date.now();
    const pageSize = resolvePageSize(dto.pageSize, SPATIAL_PAGE_CONFIG);
    const radiusMeters = dto.radiusKm * 1000;
    const take = pageSize + 1;

    const cursor = dto.cursor ? decodeCursor<DistanceCursor>(dto.cursor) : null;

    // Keyset cursor on (distance_m, id). Built as a bound-parameter fragment.
    const cursorClause = cursor
      ? Prisma.sql`AND (
          ST_Distance(l.location, ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography) > ${cursor.d}
          OR (
            ST_Distance(l.location, ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography) = ${cursor.d}
            AND l.id > ${cursor.id}
          )
        )`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<RadiusRow[]>(Prisma.sql`
      SELECT
        l.id,
        l.title,
        l.price,
        l.latitude,
        l.longitude,
        l."propertyType" AS property_type,
        ST_Distance(
          l.location,
          ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography
        ) AS distance_m
      FROM "Listing" l
      WHERE l.status = 'APPROVED'
        AND l.location IS NOT NULL
        AND ST_DWithin(
          l.location,
          ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography,
          ${radiusMeters}
        )
        ${cursorClause}
      ORDER BY distance_m ASC, l.id ASC
      LIMIT ${take}
    `);

    const countResult = await this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
      SELECT COUNT(*)::bigint AS count
      FROM "Listing" l
      WHERE l.status = 'APPROVED'
        AND l.location IS NOT NULL
        AND ST_DWithin(
          l.location,
          ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography,
          ${radiusMeters}
        )
    `);
    const total = Number(countResult[0]?.count ?? 0);

    const page = this.paginate(rows, pageSize, (r) => ({ d: r.distance_m, id: r.id }));

    await this.searchLog
      .log({
        searchType: 'radius_search',
        filters: { lat: dto.lat, lng: dto.lng, radiusKm: dto.radiusKm },
        query: null,
        totalResults: total,
        durationMs: Date.now() - started,
        accountId,
      })
      .catch(() => undefined);

    return { ...page, total, totalKind: TotalKind.Exact };
  }

  /**
   * Nearest-transit search: each approved listing with its nearest station of
   * the requested type(s), optionally filtered by max distance, ordered by
   * transit distance then id (Req 8.4-8.7).
   */
  async nearestTransitSearch(
    dto: NearestTransitSearchDto,
    accountId: string | null,
  ): Promise<PaginatedResult<TransitRow>> {
    const started = Date.now();
    const pageSize = resolvePageSize(dto.pageSize, SPATIAL_PAGE_CONFIG);
    const take = pageSize + 1;
    const type = dto.stationType ?? TransitType.Both;
    const maxDist = dto.maxDistanceM ?? null;

    const cursor = dto.cursor ? decodeCursor<DistanceCursor>(dto.cursor) : null;

    // Type filter fragment (bound parameter), 'both' matches all.
    const typeClause =
      type === TransitType.Both ? Prisma.empty : Prisma.sql`AND s."stationType" = ${type}`;

    const maxDistClause = maxDist !== null ? Prisma.sql`AND t.d <= ${maxDist}` : Prisma.empty;

    const cursorClause = cursor
      ? Prisma.sql`AND (t.d > ${cursor.d} OR (t.d = ${cursor.d} AND l.id > ${cursor.id}))`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<TransitRow[]>(Prisma.sql`
      SELECT
        l.id,
        l.title,
        l.price,
        l.latitude,
        l.longitude,
        l."propertyType" AS property_type,
        t.station_id,
        t.station_name,
        t.station_line,
        t.station_type,
        t.d AS transit_distance_m
      FROM "Listing" l
      CROSS JOIN LATERAL (
        SELECT
          s.id AS station_id,
          s.name AS station_name,
          s.line AS station_line,
          s."stationType" AS station_type,
          ST_Distance(l.location, s.location) AS d
        FROM "TransitStation" s
        WHERE s.location IS NOT NULL
          ${typeClause}
        ORDER BY l.location <-> s.location
        LIMIT 1
      ) t
      WHERE l.status = 'APPROVED'
        AND l.location IS NOT NULL
        ${maxDistClause}
        ${cursorClause}
      ORDER BY transit_distance_m ASC, l.id ASC
      LIMIT ${take}
    `);

    const page = this.paginate(rows, pageSize, (r) => ({ d: r.transit_distance_m, id: r.id }));

    await this.searchLog
      .log({
        searchType: 'nearest_transit_search',
        filters: { stationType: type, maxDistanceM: maxDist },
        query: null,
        totalResults: page.items.length,
        durationMs: Date.now() - started,
        accountId,
      })
      .catch(() => undefined);

    // total here reflects the returned page window; nearest-transit is inherently
    // per-listing so an exact global count equals total approved listings.
    return page;
  }

  /**
   * Stations nearest to a specific APPROVED listing, ordered by distance.
   * Returns an empty array if the listing does not exist, is not APPROVED, or
   * has no location (existence of non-approved listings is not revealed).
   * Uses PostGIS `<->` KNN ordering with geography distance in metres.
   */
  async stationsNearListing(
    listingId: string,
    stationType: TransitType,
    limit: number,
  ): Promise<StationNearRow[]> {
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 10);
    const typeClause =
      stationType === TransitType.Both
        ? Prisma.empty
        : Prisma.sql`AND s."stationType" = ${stationType}`;

    return this.prisma.$queryRaw<StationNearRow[]>(Prisma.sql`
      SELECT
        s.id AS station_id,
        s.name AS station_name,
        s.line AS station_line,
        s."stationType" AS station_type,
        ST_Distance(l.location, s.location) AS distance_m
      FROM "Listing" l
      CROSS JOIN "TransitStation" s
      WHERE l.id = ${listingId}
        AND l.status = 'APPROVED'
        AND l.location IS NOT NULL
        AND s.location IS NOT NULL
        ${typeClause}
      ORDER BY l.location <-> s.location
      LIMIT ${safeLimit}
    `);
  }

  /** Shared pagination assembler for spatial rows. */
  private paginate<T extends { id: string }>(
    rows: T[],
    pageSize: number,
    cursorOf: (row: T) => DistanceCursor,
  ): PaginatedResult<T> {
    const hasNext = rows.length > pageSize;
    const items = hasNext ? rows.slice(0, pageSize) : rows;
    const nextCursor =
      hasNext && items.length > 0 ? encodeCursor(cursorOf(items[items.length - 1])) : null;
    return { items, pageSize, nextCursor, total: items.length, totalKind: TotalKind.Exact };
  }
}
