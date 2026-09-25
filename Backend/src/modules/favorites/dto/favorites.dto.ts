import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

/** Add-favorite payload (Req 11.1). */
export class AddFavoriteDto {
  @ApiProperty({
    example: 'clx9a1b2c3d4e5f6g7h8i9j0k',
    maxLength: 64,
    description: 'Id of the approved listing to favorite. A missing listing returns 404.',
  })
  @IsString()
  @MaxLength(64)
  listingId!: string;
}

/** List favorites query (cursor pagination) (Req 11.4). */
export class ListFavoritesQueryDto extends PaginationQueryDto {}
