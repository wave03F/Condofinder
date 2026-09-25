import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/**
 * Shared query DTO for cursor-paginated list endpoints (Req 7.9, 11.4, 15.8).
 * `pageSize` upper bound of 100 is enforced here; the effective default is
 * applied per-feature via resolvePageSize().
 */
export class PaginationQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
