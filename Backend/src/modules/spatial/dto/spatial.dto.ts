import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export const RADIUS_MIN_KM = 0.1; // Req 8.1
export const RADIUS_MAX_KM = 50; // Req 8.1
export const TRANSIT_DIST_MIN_M = 100; // Req 8.6
export const TRANSIT_DIST_MAX_M = 10_000; // Req 8.6
export const SPATIAL_MAX_PAGE_SIZE = 100; // Req 8.9

/** Station type filter for nearest-transit search (Req 8.4). */
export enum TransitType {
  BTS = 'BTS',
  MRT = 'MRT',
  Both = 'both',
}

/** Query for stations nearest to a specific listing (GET /listings/:id/nearest-transit). */
export class StationsNearListingDto {
  @ApiPropertyOptional({
    enum: TransitType,
    example: TransitType.Both,
    description: 'Filter by station type: `BTS`, `MRT`, or `both`. Defaults to `both`.',
  })
  @IsOptional()
  @IsEnum(TransitType)
  stationType?: TransitType;

  @ApiPropertyOptional({
    example: 3,
    minimum: 1,
    maximum: 10,
    description: 'Max number of nearest stations to return (1..10). Defaults to 3.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number;
}

/** Radius search around a point (Req 8.1). */
export class RadiusSearchDto {
  @ApiProperty({ example: 13.7466, description: 'Centre latitude (WGS84), -90..90.' })
  @Type(() => Number)
  @IsLatitude()
  lat!: number;

  @ApiProperty({ example: 100.5347, description: 'Centre longitude (WGS84), -180..180.' })
  @Type(() => Number)
  @IsLongitude()
  lng!: number;

  @ApiProperty({
    example: 2,
    minimum: RADIUS_MIN_KM,
    maximum: RADIUS_MAX_KM,
    description: 'Search radius in kilometres (0.1..50).',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(RADIUS_MIN_KM)
  @Max(RADIUS_MAX_KM)
  radiusKm!: number;

  @ApiPropertyOptional({
    example: 20,
    minimum: 1,
    maximum: SPATIAL_MAX_PAGE_SIZE,
    description: 'Number of results per page (1-100). Defaults to the server page size.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SPATIAL_MAX_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({
    example: 'eyJkaXN0YW5jZSI6MTIzNC41LCJpZCI6ImNseDlhMWIyYyJ9',
    description: 'Opaque pagination cursor returned as `nextCursor` by a previous response.',
  })
  @IsOptional()
  @IsString()
  cursor?: string;
}

/** Nearest-transit search (Req 8.4-8.7). */
export class NearestTransitSearchDto {
  @ApiPropertyOptional({
    enum: TransitType,
    example: TransitType.BTS,
    description: 'Filter by station type: `BTS`, `MRT`, or `both`. Defaults to `both`.',
  })
  @IsOptional()
  @IsEnum(TransitType)
  stationType?: TransitType;

  @ApiPropertyOptional({
    example: 800,
    minimum: TRANSIT_DIST_MIN_M,
    maximum: TRANSIT_DIST_MAX_M,
    description: 'Maximum walking distance to a station in metres (100..10000).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(TRANSIT_DIST_MIN_M)
  @Max(TRANSIT_DIST_MAX_M)
  maxDistanceM?: number;

  @ApiPropertyOptional({
    example: 20,
    minimum: 1,
    maximum: SPATIAL_MAX_PAGE_SIZE,
    description: 'Number of results per page (1-100). Defaults to the server page size.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SPATIAL_MAX_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({
    example: 'eyJkaXN0YW5jZSI6NDIzLjcsImlkIjoiY2x4OWExYjJjIn0',
    description: 'Opaque pagination cursor returned as `nextCursor` by a previous response.',
  })
  @IsOptional()
  @IsString()
  cursor?: string;
}
