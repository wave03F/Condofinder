import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { ComparisonService } from './comparison.service';
import { AddMemberDto, CreateComparisonDto } from './dto/comparison.dto';

/**
 * Comparison list endpoints (Req 12). User-scoped (role USER). Value_Score is
 * recomputed on read (Req 12.11).
 */
@ApiTags('Comparison')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('comparisons')
@Roles(Role.USER)
export class ComparisonController {
  constructor(private readonly comparison: ComparisonService) {}

  @Post()
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a comparison list',
    description:
      'Creates an empty, user-scoped comparison list with the given name (1–100 characters).',
  })
  @ApiResponse({ status: 201, description: 'Comparison list created.' })
  @ApiUnprocessable()
  async create(@CurrentUser('id') userId: string, @Body() dto: CreateComparisonDto) {
    return this.comparison.create(userId, dto.name);
  }

  @Get()
  @SkipThrottle()
  @ApiOperation({
    summary: 'List my comparison lists',
    description: 'Returns all comparison lists owned by the authenticated user.',
  })
  @ApiResponse({ status: 200, description: "The user's comparison lists." })
  async list(@CurrentUser('id') userId: string) {
    return this.comparison.listForUser(userId);
  }

  @Get(':id')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get a comparison list',
    description:
      'Returns a single comparison list with its members and a freshly recomputed, versioned Value Score for each. Not owned or missing returns 404.',
  })
  @ApiResponse({ status: 200, description: 'The comparison list with members and Value Scores.' })
  @ApiNotFound()
  async read(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.comparison.read(id, userId);
  }

  @Post(':id/members')
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add a listing to a comparison list',
    description:
      'Adds an approved listing to the comparison list. A missing list/listing returns 404; exceeding the per-list member cap returns 422.',
  })
  @ApiResponse({ status: 200, description: 'Listing added to the comparison list.' })
  @ApiNotFound()
  @ApiUnprocessable()
  async addMember(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.comparison.addMember(id, userId, dto.listingId);
  }

  @Delete(':id/members/:listingId')
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a listing from a comparison list',
    description:
      'Removes the given listing from the comparison list. A missing list/member returns 404.',
  })
  @ApiResponse({ status: 204, description: 'Listing removed from the comparison list.' })
  @ApiNotFound()
  async removeMember(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Param('listingId') listingId: string,
  ): Promise<void> {
    await this.comparison.removeMember(id, userId, listingId);
  }
}
