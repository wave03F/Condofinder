import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import { ApiAuthErrors, ApiNotFound } from '../../common/swagger/api-error-responses.decorator';
import { AddFavoriteDto, ListFavoritesQueryDto } from './dto/favorites.dto';
import { FavoritesService } from './favorites.service';

/**
 * Favorites endpoints (Req 11). All routes are scoped to the authenticated user
 * (role USER). Adding/removing use the mutation rate-limit bucket (Req 17.7).
 */
@ApiTags('Favorites')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('favorites')
@Roles(Role.USER)
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Post()
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add a listing to my favorites',
    description:
      'Favorites an approved listing for the authenticated user. Idempotent: returns 200 whether the favorite was newly created or already present. A missing listing returns 404.',
  })
  @ApiResponse({ status: 200, description: 'Favorite created or already present.' })
  @ApiNotFound()
  async add(@CurrentUser('id') userId: string, @Body() dto: AddFavoriteDto) {
    // Idempotent: 200 whether newly created or already present (Req 11.2).
    return this.favorites.add(userId, dto.listingId);
  }

  @Get()
  @SkipThrottle()
  @ApiOperation({
    summary: 'List my favorites',
    description:
      "Returns the authenticated user's favorite listings with opaque cursor pagination.",
  })
  @ApiResponse({ status: 200, description: 'A page of favorites.' })
  async list(@CurrentUser('id') userId: string, @Query() query: ListFavoritesQueryDto) {
    return this.favorites.list(userId, query.cursor, query.pageSize);
  }

  @Get(':listingId/status')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Check whether a listing is in my favorites',
    description:
      'Returns `{ favorited: boolean }` for the given listing id, scoped to the authenticated user. Used to seed the favorite toggle on the listing page.',
  })
  @ApiResponse({ status: 200, description: 'Favorited status for the listing.' })
  async status(
    @CurrentUser('id') userId: string,
    @Param('listingId') listingId: string,
  ): Promise<{ favorited: boolean }> {
    return this.favorites.isFavorited(userId, listingId);
  }

  @Delete(':listingId')
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a listing from my favorites',
    description:
      'Removes the favorite for the given listing id. A favorite that does not exist returns 404.',
  })
  @ApiResponse({ status: 204, description: 'Favorite removed.' })
  @ApiNotFound()
  async remove(
    @CurrentUser('id') userId: string,
    @Param('listingId') listingId: string,
  ): Promise<void> {
    await this.favorites.remove(userId, listingId);
  }
}
