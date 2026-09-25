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
import { NearestTransitSearchDto, RadiusSearchDto } from './dto/spatial.dto';
import { SpatialService } from './spatial.service';

/**
 * Public spatial search endpoints (Req 8). Rate limited to the search bucket
 * (60/min, Req 17.6). Optional Bearer token attributes the search to a hashed
 * account id in Search_Log (Req 14.1).
 */
@ApiTags('Spatial')
@ApiRateLimited()
@Controller('search')
@Public()
@Throttle({ [THROTTLE_SEARCH]: {} })
@SkipThrottle({ auth: true, mutation: true, chat: true })
export class SpatialController {
  constructor(
    private readonly spatial: SpatialService,
    private readonly tokens: TokenService,
  ) {}

  @Get('radius')
  @ApiOperation({
    summary: 'Search listings within a radius',
    description:
      'Returns approved listings within `radiusKm` of a WGS84 point, ordered by distance, using PostGIS geography with cursor pagination. Public endpoint.',
  })
  @ApiResponse({
    status: 200,
    description: 'A page of listings within the radius, each with its distance in metres.',
  })
  @ApiUnprocessable()
  async radius(@Query() dto: RadiusSearchDto, @Req() req: Request) {
    return this.spatial.radiusSearch(dto, await this.optionalAccountId(req));
  }

  @Get('nearest-transit')
  @ApiOperation({
    summary: 'Search listings near a transit station',
    description:
      'Returns approved listings within `maxDistanceM` of a transit station (optionally filtered by BTS/MRT), ordered by distance, using PostGIS with cursor pagination. Public endpoint.',
  })
  @ApiResponse({
    status: 200,
    description:
      'A page of listings near transit, each with the nearest station and distance in metres.',
  })
  @ApiUnprocessable()
  async nearestTransit(@Query() dto: NearestTransitSearchDto, @Req() req: Request) {
    return this.spatial.nearestTransitSearch(dto, await this.optionalAccountId(req));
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
