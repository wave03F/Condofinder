import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../../common/auth/public.decorator';
import { THROTTLE_SEARCH } from '../../common/throttler/throttler-config.service';
import {
  ApiRateLimited,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { TokenService } from '../auth/token.service';
import { SearchListingsQueryDto } from './dto/search.dto';
import { SearchService } from './search.service';

/**
 * Public listing search (Req 7). Rate limited to 60/min per account or IP
 * (Req 17.6). The endpoint is public, but if a valid Bearer token is present the
 * account id is captured (hashed) for Search_Log (Req 14.1).
 */
@ApiTags('Search')
@ApiRateLimited()
@Controller('search/listings')
@Public()
@Throttle({ [THROTTLE_SEARCH]: {} })
@SkipThrottle({ auth: true, mutation: true, chat: true })
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Search listings by text and structured filters',
    description:
      'Deterministic, case-insensitive text search over approved listings with structured filters (price, area, rooms, property type, amenities), sorting, and opaque cursor pagination. Public endpoint; an optional Bearer token attributes the search to a hashed account id.',
  })
  @ApiResponse({
    status: 200,
    description: 'A page of matching listings with an opaque `nextCursor` when more results exist.',
  })
  @ApiUnprocessable()
  async searchListings(@Query() query: SearchListingsQueryDto, @Req() req: Request) {
    const accountId = await this.resolveOptionalAccountId(req);
    return this.search.search(query, accountId);
  }

  /** Best-effort extraction of the account id from an optional Bearer token. */
  private async resolveOptionalAccountId(req: Request): Promise<string | null> {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string') return null;
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value) return null;
    try {
      const user = await this.tokens.verifyAccessToken(value.trim());
      return user.id;
    } catch {
      return null; // invalid token on a public endpoint -> treat as anonymous
    }
  }
}
