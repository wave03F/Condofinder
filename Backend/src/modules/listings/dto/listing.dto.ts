import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// Validation ranges (Req 6.3, 6.4, 6.5, 18.6).
export const PRICE_MIN = 0;
export const PRICE_MAX = 1_000_000_000; // Req 6.3
export const AREA_MAX = 10_000; // Req 6.4
export const ROOM_MIN = 0;
export const ROOM_MAX = 100; // Req 6.5

/**
 * Create-listing payload (Req 6.2). All schema-required fields are provided;
 * ranges are validated here. Coordinates are WGS84 (Req 18.6). A created listing
 * starts as DRAFT with the caller as owner (Req 6.1).
 */
export class CreateListingDto {
  @ApiProperty({
    example: 'The Estelle Phrom Phong',
    maxLength: 200,
    description: 'Condominium project/building name.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  projectName!: string;

  @ApiProperty({
    example: 'Luxury 2-Bedroom near BTS Phrom Phong',
    maxLength: 200,
    description: 'Listing headline.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @ApiProperty({
    example:
      'Fully furnished 2-bedroom unit on a high floor with city views, 5 minutes walk to BTS Phrom Phong.',
    maxLength: 5000,
    description: 'Free-text listing description.',
  })
  @IsString()
  @MaxLength(5000)
  description!: string;

  @ApiProperty({ example: 'condo', maxLength: 50, description: 'Property type label.' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  propertyType!: string;

  @ApiProperty({
    example: 12500000,
    minimum: PRICE_MIN,
    maximum: PRICE_MAX,
    description: 'Sale price in THB (integer, 0..1e9).',
  })
  @Type(() => Number)
  @IsInt()
  @Min(PRICE_MIN)
  @Max(PRICE_MAX)
  price!: number;

  @ApiProperty({
    example: 65.5,
    minimum: 0.01,
    maximum: AREA_MAX,
    description: 'Unit area in square metres (0.01..10000).',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(AREA_MAX)
  areaSqm!: number;

  @ApiProperty({
    example: 2,
    minimum: ROOM_MIN,
    maximum: ROOM_MAX,
    description: 'Number of bedrooms (0..100).',
  })
  @Type(() => Number)
  @IsInt()
  @Min(ROOM_MIN)
  @Max(ROOM_MAX)
  bedrooms!: number;

  @ApiProperty({
    example: 2,
    minimum: ROOM_MIN,
    maximum: ROOM_MAX,
    description: 'Number of bathrooms (0..100).',
  })
  @Type(() => Number)
  @IsInt()
  @Min(ROOM_MIN)
  @Max(ROOM_MAX)
  bathrooms!: number;

  @ApiProperty({
    example: 18,
    minimum: -10,
    maximum: 300,
    required: false,
    description: 'Floor number (optional, -10..300).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-10)
  @Max(300)
  floor?: number;

  @ApiProperty({ example: '99 Sukhumvit Road', maxLength: 300, description: 'Street address.' })
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  address!: string;

  @ApiProperty({ example: 'Khlong Toei', maxLength: 100, description: 'District (khet).' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  district!: string;

  @ApiProperty({ example: 'Khlong Tan', maxLength: 100, description: 'Subdistrict (khwaeng).' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subdistrict!: string;

  @ApiProperty({ example: 13.730556, description: 'Latitude in WGS84 (-90..90).' })
  @Type(() => Number)
  @IsLatitude()
  latitude!: number;

  @ApiProperty({ example: 100.569444, description: 'Longitude in WGS84 (-180..180).' })
  @Type(() => Number)
  @IsLongitude()
  longitude!: number;

  @ApiProperty({
    example: ['pool', 'gym', 'parking'],
    required: false,
    type: [String],
    description: 'Amenity codes to tag the listing with (unique). Unknown codes are rejected.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  amenityCodes?: string[];
}

/**
 * Update-listing payload. All fields optional; provided fields are validated
 * with the same ranges. Editing published fields of an APPROVED listing sends it
 * back to PENDING_REVIEW (Req 6.10).
 */
export class UpdateListingDto {
  @ApiProperty({
    example: 'The Estelle Phrom Phong',
    maxLength: 200,
    required: false,
    description: 'Condominium project/building name.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  projectName?: string;

  @ApiProperty({
    example: 'Luxury 2-Bedroom near BTS Phrom Phong',
    maxLength: 200,
    required: false,
    description: 'Listing headline.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @ApiProperty({
    example: 'Newly renovated 2-bedroom unit with a fitted kitchen and covered parking.',
    maxLength: 5000,
    required: false,
    description: 'Free-text listing description.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiProperty({
    example: 'condo',
    maxLength: 50,
    required: false,
    description: 'Property type label.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  propertyType?: string;

  @ApiProperty({
    example: 11900000,
    minimum: PRICE_MIN,
    maximum: PRICE_MAX,
    required: false,
    description: 'Sale price in THB (integer, 0..1e9).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PRICE_MIN)
  @Max(PRICE_MAX)
  price?: number;

  @ApiProperty({
    example: 65.5,
    minimum: 0.01,
    maximum: AREA_MAX,
    required: false,
    description: 'Unit area in square metres (0.01..10000).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(AREA_MAX)
  areaSqm?: number;

  @ApiProperty({
    example: 2,
    minimum: ROOM_MIN,
    maximum: ROOM_MAX,
    required: false,
    description: 'Number of bedrooms (0..100).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(ROOM_MIN)
  @Max(ROOM_MAX)
  bedrooms?: number;

  @ApiProperty({
    example: 2,
    minimum: ROOM_MIN,
    maximum: ROOM_MAX,
    required: false,
    description: 'Number of bathrooms (0..100).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(ROOM_MIN)
  @Max(ROOM_MAX)
  bathrooms?: number;

  @ApiProperty({
    example: 18,
    minimum: -10,
    maximum: 300,
    required: false,
    description: 'Floor number (-10..300).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-10)
  @Max(300)
  floor?: number;

  @ApiProperty({
    example: '99 Sukhumvit Road',
    maxLength: 300,
    required: false,
    description: 'Street address.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  address?: string;

  @ApiProperty({
    example: 'Khlong Toei',
    maxLength: 100,
    required: false,
    description: 'District (khet).',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  district?: string;

  @ApiProperty({
    example: 'Khlong Tan',
    maxLength: 100,
    required: false,
    description: 'Subdistrict (khwaeng).',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subdistrict?: string;

  @ApiProperty({ example: 13.730556, required: false, description: 'Latitude in WGS84 (-90..90).' })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  latitude?: number;

  @ApiProperty({
    example: 100.569444,
    required: false,
    description: 'Longitude in WGS84 (-180..180).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  longitude?: number;

  @ApiProperty({
    example: ['pool', 'gym', 'parking'],
    required: false,
    type: [String],
    description:
      'Amenity codes to tag the listing with (unique). Replaces the existing set when provided.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  amenityCodes?: string[];
}

/** Admin rejection payload (Req 6.9): reason 1..1000 chars. */
export class RejectListingDto {
  @ApiProperty({
    example: 'Photos do not match the described unit; please re-upload accurate images.',
    minLength: 1,
    maxLength: 1000,
    description: 'Reason for rejecting the listing (shown to the agent).',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason!: string;
}
