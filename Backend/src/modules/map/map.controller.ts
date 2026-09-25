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
import { MapBoundsQueryDto } from './dto/map.dto';
import { MapService } from './map.service';

/**
 * Public map data endpoint (Req 9). Rate limited to the search bucket (Req 17.6).
 */
@ApiTags('Map')
@ApiRateLimited()
@Controller('map')
@Public()
@Throttle({ [THROTTLE_SEARCH]: {} })
@SkipThrottle({ auth: true, mutation: true, chat: true })
export class MapController {
  constructor(
    private readonly map: MapService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get map pins within bounds',
    description:
      'Returns approved-listing pins within the given WGS84 bounding box, optionally filtered like search. When the result set is large the server returns grid-clustered points instead of individual pins. Public endpoint.',
  })
  @ApiResponse({
    status: 200,
    description: 'Map pins or clusters scoped to the requested bounds.',
  })
  @ApiUnprocessable()
  async getMapData(@Query() dto: MapBoundsQueryDto, @Req() req: Request) {
    return this.map.mapData(dto, await this.optionalAccountId(req));
  }

  private async optionalAccountId(req: Request): Promise<string | null> {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string') return null;
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value) return null;
    try {
      return (await this.tokens.verifyAccessToken(value.trim())).id;
    } catch {
      return null;
    }
  }
}
