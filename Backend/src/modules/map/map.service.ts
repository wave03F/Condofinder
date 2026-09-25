import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { SearchLogService } from '../../common/logging/search-log.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AmenityMatchMode } from '../search/dto/search.dto';
import { MapBoundsQueryDto } from './dto/map.dto';

const MAX_MAP_ITEMS = 500; // Req 9.2
const GRID_N = 22; // 22x22 = 484 cells (<= 500) for clustering (Req 9.3)

export interface MapPin {
  type: 'pin';
  id: string;
  latitude: number;
  longitude: number;
  price: number;
  title: string;
  primaryImageKey: string | null;
  propertyType: string;
}

export interface MapCluster {
  type: 'cluster';
  count: number;
  centroidLat: number;
  centroidLng: number;
}

export interface MapResponse {
  mode: 'pins' | 'clusters';
  total: number;
  items: (MapPin | MapCluster)[];
}

/**
 * Map data within bounds (Req 9). Returns individual pins when <= 500 listings
 * match, or grid clusters (count + centroid) when more, capped at 500 items
 * (Req 9.2-9.4). Uses raw parameterized PostGIS SQL (Req 1.4, 1.5).
 */
@Injectable()
export class MapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly searchLog: SearchLogService,
  ) {}

  /** Validates bounds: min < max and within WGS84 (Req 9.5). */
  private validateBounds(dto: MapBoundsQueryDto): void {
    const fieldErrors: Record<string, string> = {};
    if (dto.minLat >= dto.maxLat) fieldErrors.minLat = 'minLat must be less than maxLat';
    if (dto.minLng >= dto.maxLng) fieldErrors.minLng = 'minLng must be less than maxLng';
    if (Object.keys(fieldErrors).length > 0) {
      throw AppError.validation('Validation failed', fieldErrors); // Req 9.5
    }
  }

  /** Builds parameterized filter fragments shared by count/pins/clusters. */
  private buildFilters(dto: MapBoundsQueryDto): Prisma.Sql[] {
    const frags: Prisma.Sql[] = [
      Prisma.sql`l.status = 'APPROVED'`,
      Prisma.sql`l.location IS NOT NULL`,
      // Bounds envelope (Req 9.1).
      Prisma.sql`l.location && ST_MakeEnvelope(${dto.minLng}, ${dto.minLat}, ${dto.maxLng}, ${dto.maxLat}, 4326)::geography`,
    ];
    if (dto.priceMin !== undefined) frags.push(Prisma.sql`l.price >= ${dto.priceMin}`);
    if (dto.priceMax !== undefined) frags.push(Prisma.sql`l.price <= ${dto.priceMax}`);
    if (dto.propertyType) frags.push(Prisma.sql`l."propertyType" = ${dto.propertyType}`);
    if (dto.areaMin !== undefined) frags.push(Prisma.sql`l."areaSqm" >= ${dto.areaMin}`);
    if (dto.areaMax !== undefined) frags.push(Prisma.sql`l."areaSqm" <= ${dto.areaMax}`);
    if (dto.bedrooms !== undefined) frags.push(Prisma.sql`l.bedrooms = ${dto.bedrooms}`);
    if (dto.bathrooms !== undefined) frags.push(Prisma.sql`l.bathrooms = ${dto.bathrooms}`);

    // Amenity filters (Req 9.6, reusing search semantics).
    if (dto.amenities && dto.amenities.length > 0) {
      const mode = dto.amenityMode ?? AmenityMatchMode.All;
      if (mode === AmenityMatchMode.All) {
        for (const code of dto.amenities) {
          frags.push(Prisma.sql`EXISTS (
            SELECT 1 FROM "ListingAmenity" la JOIN "Amenity" a ON a.id = la."amenityId"
            WHERE la."listingId" = l.id AND a.code = ${code}
          )`);
        }
      } else {
        frags.push(Prisma.sql`EXISTS (
          SELECT 1 FROM "ListingAmenity" la JOIN "Amenity" a ON a.id = la."amenityId"
          WHERE la."listingId" = l.id AND a.code IN (${Prisma.join(dto.amenities)})
        )`);
      }
    }
    return frags;
  }

  async mapData(dto: MapBoundsQueryDto, accountId: string | null): Promise<MapResponse> {
    const started = Date.now();
    this.validateBounds(dto);

    const where = Prisma.join(this.buildFilters(dto), ' AND ');

    const countRes = await this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
      SELECT COUNT(*)::bigint AS count FROM "Listing" l WHERE ${where}
    `);
    const total = Number(countRes[0]?.count ?? 0);

    let response: MapResponse;
    if (total <= MAX_MAP_ITEMS) {
      response = { mode: 'pins', total, items: await this.fetchPins(where) };
    } else {
      response = { mode: 'clusters', total, items: await this.fetchClusters(dto, where) };
    }

    await this.searchLog
      .log({
        searchType: 'map_bounds',
        filters: {
          bounds: {
            minLat: dto.minLat,
            minLng: dto.minLng,
            maxLat: dto.maxLat,
            maxLng: dto.maxLng,
          },
          mode: response.mode,
        },
        query: null,
        totalResults: total,
        durationMs: Date.now() - started,
        accountId,
      })
      .catch(() => undefined);

    return response;
  }

  /** Individual pins with primary image (Req 9.4), capped at 500. */
  private async fetchPins(where: Prisma.Sql): Promise<MapPin[]> {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        latitude: number;
        longitude: number;
        price: number;
        title: string;
        property_type: string;
        primary_image_key: string | null;
      }[]
    >(Prisma.sql`
      SELECT
        l.id, l.latitude, l.longitude, l.price, l.title,
        l."propertyType" AS property_type,
        (
          SELECT img."objectKey" FROM "ListingImage" img
          WHERE img."listingId" = l.id AND img.status = 'BOUND'
          ORDER BY img."isPrimary" DESC, img."createdAt" ASC
          LIMIT 1
        ) AS primary_image_key
      FROM "Listing" l
      WHERE ${where}
      ORDER BY l.id ASC
      LIMIT ${MAX_MAP_ITEMS}
    `);
    return rows.map((r) => ({
      type: 'pin',
      id: r.id,
      latitude: r.latitude,
      longitude: r.longitude,
      price: r.price,
      title: r.title,
      primaryImageKey: r.primary_image_key,
      propertyType: r.property_type,
    }));
  }

  /**
   * Grid clustering: partition the bounds into GRID_N x GRID_N cells and return
   * each non-empty cell's count and centroid (Req 9.3), capped at 500.
   */
  private async fetchClusters(dto: MapBoundsQueryDto, where: Prisma.Sql): Promise<MapCluster[]> {
    const latStep = (dto.maxLat - dto.minLat) / GRID_N;
    const lngStep = (dto.maxLng - dto.minLng) / GRID_N;

    const rows = await this.prisma.$queryRaw<
      { cnt: bigint; clat: number; clng: number }[]
    >(Prisma.sql`
      SELECT
        COUNT(*)::bigint AS cnt,
        AVG(l.latitude) AS clat,
        AVG(l.longitude) AS clng
      FROM "Listing" l
      WHERE ${where}
      GROUP BY
        FLOOR((l.latitude - ${dto.minLat}) / ${latStep}),
        FLOOR((l.longitude - ${dto.minLng}) / ${lngStep})
      ORDER BY cnt DESC
      LIMIT ${MAX_MAP_ITEMS}
    `);
    return rows.map((r) => ({
      type: 'cluster',
      count: Number(r.cnt),
      centroidLat: Number(r.clat),
      centroidLng: Number(r.clng),
    }));
  }
}
