import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { AccountStatus, ListingStatus, Role } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

/** List accounts with filters (Req 15.1). */
export class ListAccountsQueryDto extends PaginationQueryDto {
  @ApiProperty({
    required: false,
    enum: Role,
    example: Role.AGENT,
    description: 'Filter by account role.',
  })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiProperty({
    required: false,
    enum: AccountStatus,
    example: AccountStatus.ACTIVE,
    description: 'Filter by account status.',
  })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiProperty({
    required: false,
    example: 'jane',
    maxLength: 254,
    description: 'Case-insensitive substring match against the account email.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string; // substring match

  @ApiProperty({
    required: false,
    example: '2026-01-01T00:00:00.000Z',
    description: 'Include accounts created on or after this ISO-8601 timestamp.',
  })
  @IsOptional()
  @IsString()
  createdFrom?: string; // ISO date

  @ApiProperty({
    required: false,
    example: '2026-12-31T23:59:59.999Z',
    description: 'Include accounts created on or before this ISO-8601 timestamp.',
  })
  @IsOptional()
  @IsString()
  createdTo?: string;
}

/** List listings with filters (Req 15.2). */
export class ListListingsQueryDto extends PaginationQueryDto {
  @ApiProperty({
    required: false,
    enum: ListingStatus,
    example: ListingStatus.PENDING_REVIEW,
    description: 'Filter by listing lifecycle status.',
  })
  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;

  @ApiProperty({
    required: false,
    example: 'clx9a1b2c3d4e5f6g7h8i9j0k',
    maxLength: 64,
    description: 'Filter by the owning agent account id.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  ownerId?: string;

  @ApiProperty({
    required: false,
    example: '2026-01-01T00:00:00.000Z',
    description: 'Include listings created on or after this ISO-8601 timestamp.',
  })
  @IsOptional()
  @IsString()
  createdFrom?: string;

  @ApiProperty({
    required: false,
    example: '2026-12-31T23:59:59.999Z',
    description: 'Include listings created on or before this ISO-8601 timestamp.',
  })
  @IsOptional()
  @IsString()
  createdTo?: string;

  @ApiProperty({
    required: false,
    example: '2026-01-01T00:00:00.000Z',
    description: 'Include listings updated on or after this ISO-8601 timestamp.',
  })
  @IsOptional()
  @IsString()
  updatedFrom?: string;

  @ApiProperty({
    required: false,
    example: '2026-12-31T23:59:59.999Z',
    description: 'Include listings updated on or before this ISO-8601 timestamp.',
  })
  @IsOptional()
  @IsString()
  updatedTo?: string;
}

/** Change an account's role (Req 5.7, 15.9). */
export class ChangeRoleDto {
  @ApiProperty({
    enum: Role,
    example: Role.AGENT,
    description: 'New role to assign. Demoting the last remaining admin is rejected with 409.',
  })
  @IsEnum(Role)
  role!: Role;
}

/** Trend grouping (Req 15.6). */
export enum TrendGroup {
  Daily = 'daily',
  Weekly = 'weekly',
  Monthly = 'monthly',
}

/** Dashboard stats date range (Req 15.5). */
export class StatsQueryDto {
  @ApiProperty({
    required: false,
    example: '2026-01-01T00:00:00.000Z',
    description: 'Start of the stats window (ISO-8601). Defaults are applied when omitted.',
  })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiProperty({
    required: false,
    example: '2026-12-31T23:59:59.999Z',
    description: 'End of the stats window (ISO-8601). Defaults are applied when omitted.',
  })
  @IsOptional()
  @IsString()
  to?: string;
}

/** Trends query with a range capped at 366 days (Req 15.6). */
export class TrendsQueryDto {
  @ApiProperty({
    example: '2026-01-01T00:00:00.000Z',
    description:
      'Start of the trends window (ISO-8601). Required. The window is capped at 366 days.',
  })
  @IsString()
  from!: string;

  @ApiProperty({
    example: '2026-03-31T23:59:59.999Z',
    description: 'End of the trends window (ISO-8601). Required. The window is capped at 366 days.',
  })
  @IsString()
  to!: string;

  @ApiProperty({
    required: false,
    enum: TrendGroup,
    example: TrendGroup.Daily,
    description: 'Grouping granularity for the trend buckets.',
  })
  @IsOptional()
  @IsEnum(TrendGroup)
  group?: TrendGroup;
}
