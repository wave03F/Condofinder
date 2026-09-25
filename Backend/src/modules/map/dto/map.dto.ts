import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
} from 'class-validator';
import { AREA_MAX, PRICE_MAX, PRICE_MIN, ROOM_MAX, ROOM_MIN } from '../../listings/dto/listing.dto';
import { AmenityMatchMode } from '../../search/dto/search.dto';

function toStringArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * Map bounds + structured filters (Req 9). Coordinates are WGS84; the service
 * rejects min >= max or out-of-range bounds with 422 (Req 9.5).
 */
export class MapBoundsQueryDto {
  @ApiProperty({
    example: 13.72,
    minimum: -90,
    maximum: 90,
    description: 'South edge latitude (WGS84). Must be < maxLat.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  minLat!: number;

  @ApiProperty({
    example: 100.5,
    minimum: -180,
    maximum: 180,
    description: 'West edge longitude (WGS84). Must be < maxLng.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  minLng!: number;

  @ApiProperty({
    example: 13.78,
    minimum: -90,
    maximum: 90,
    description: 'North edge latitude (WGS84). Must be > minLat.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  maxLat!: number;

  @ApiProperty({
    example: 100.58,
    minimum: -180,
    maximum: 180,
    description: 'East edge longitude (WGS84). Must be > minLng.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  maxLng!: number;

  // Structured filters (same as search) (Req 9.6)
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
}
