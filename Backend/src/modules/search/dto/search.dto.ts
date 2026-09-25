import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AREA_MAX, PRICE_MAX, PRICE_MIN, ROOM_MAX, ROOM_MIN } from '../../listings/dto/listing.dto';

/** Amenity match modes (Req 7.4). */
export enum AmenityMatchMode {
  All = 'all',
  Any = 'any',
}

/** Result ordering options (Req 7.7, 7.8). */
export enum SearchSort {
  UpdatedDesc = 'updated_desc', // default (Req 7.7)
  PriceAsc = 'price_asc',
  PriceDesc = 'price_desc',
  PricePerSqmAsc = 'price_per_sqm_asc',
  PricePerSqmDesc = 'price_per_sqm_desc',
}

/** Splits a comma-separated query param into a trimmed string array. */
function toStringArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * Query parameters for structured + text search (Req 7). Per-field ranges are
 * validated here; cross-field checks (min <= max) are enforced in the service
 * so a precise field name can be reported (Req 7.6).
 */
export class SearchListingsQueryDto {
  // Manual text search (Req 7.1, 7.2)
  @ApiPropertyOptional({
    example: 'sukhumvit condo',
    minLength: 1,
    maxLength: 200,
    description:
      'Free-text query matched case-insensitively against title, project name, and description.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  q?: string;

  // Structured filters (Req 7.3)
  @ApiPropertyOptional({
    example: 2000000,
    minimum: PRICE_MIN,
    maximum: PRICE_MAX,
    description: 'Minimum price in THB (inclusive).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PRICE_MIN)
  @Max(PRICE_MAX)
  priceMin?: number;

  @ApiPropertyOptional({
    example: 8000000,
    minimum: PRICE_MIN,
    maximum: PRICE_MAX,
    description: 'Maximum price in THB (inclusive). Must be >= priceMin.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PRICE_MIN)
  @Max(PRICE_MAX)
  priceMax?: number;

  @ApiPropertyOptional({
    example: 'condo',
    maxLength: 50,
    description: 'Property type filter (case-insensitive exact match).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  propertyType?: string;

  @ApiPropertyOptional({
    example: 30,
    minimum: 0,
    maximum: AREA_MAX,
    description: 'Minimum usable area in square metres (inclusive).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(AREA_MAX)
  areaMin?: number;

  @ApiPropertyOptional({
    example: 80,
    minimum: 0,
    maximum: AREA_MAX,
    description: 'Maximum usable area in square metres (inclusive). Must be >= areaMin.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(AREA_MAX)
  areaMax?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: ROOM_MIN,
    maximum: ROOM_MAX,
    description: 'Minimum number of bedrooms (inclusive).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(ROOM_MIN)
  @Max(ROOM_MAX)
  bedrooms?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: ROOM_MIN,
    maximum: ROOM_MAX,
    description: 'Minimum number of bathrooms (inclusive).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(ROOM_MIN)
  @Max(ROOM_MAX)
  bathrooms?: number;

  @ApiPropertyOptional({
    example: ['pool', 'gym'],
    type: [String],
    description: 'Amenity codes to filter by. Accepts a comma-separated string or repeated params.',
  })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @ApiPropertyOptional({
    enum: AmenityMatchMode,
    example: AmenityMatchMode.All,
    description:
      'How amenities are matched: `all` (must have every one) or `any` (at least one). Defaults to `all`.',
  })
  @IsOptional()
  @IsEnum(AmenityMatchMode)
  amenityMode?: AmenityMatchMode;

  // Sort + pagination (Req 7.7-7.9)
  @ApiPropertyOptional({
    enum: SearchSort,
    example: SearchSort.UpdatedDesc,
    description: 'Result ordering. Defaults to `updated_desc` (most recently updated first).',
  })
  @IsOptional()
  @IsEnum(SearchSort)
  sort?: SearchSort;

  @ApiPropertyOptional({
    example: 'eyJ1cGRhdGVkQXQiOiIyMDI2LTA5LTAxVDEwOjAwOjAwLjAwMFoiLCJpZCI6ImNseDlhMWIyYyJ9',
    description: 'Opaque pagination cursor returned as `nextCursor` by a previous response.',
  })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({
    example: 20,
    minimum: 1,
    maximum: 100,
    description: 'Number of results per page (1-100). Defaults to the server page size.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
