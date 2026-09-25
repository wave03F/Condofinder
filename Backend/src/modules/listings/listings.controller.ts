import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { CreateListingDto, RejectListingDto, UpdateListingDto } from './dto/listing.dto';
import { serializeListingFull, serializeListingPublic } from './listing.serializer';
import { ListingsService } from './listings.service';

/**
 * Listing endpoints (Req 6). Agent-owned mutations require role AGENT and
 * operate only on owned listings; moderation requires role ADMIN. The public
 * GET returns only APPROVED listings (Req 6.12).
 */
@ApiTags('Listings')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('listings')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  // ── Agent: manage own listings (Req 6.1-6.2, 6.6, 6.10, 6.11) ──

  @Post()
  @Roles(Role.AGENT)
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a listing (agent)',
    description:
      'Creates a new listing owned by the calling agent. The listing starts in `DRAFT` status and is not publicly visible until submitted, reviewed, and approved.',
  })
  @ApiResponse({ status: 201, description: 'Listing created (status DRAFT).' })
  @ApiUnprocessable()
  async create(@CurrentUser('id') agentId: string, @Body() dto: CreateListingDto) {
    return serializeListingFull(await this.listings.create(agentId, dto));
  }

  @Get('mine')
  @Roles(Role.AGENT)
  @SkipThrottle()
  @ApiOperation({
    summary: 'List my listings (agent)',
    description: 'Returns all listings owned by the calling agent, in any status.',
  })
  @ApiResponse({ status: 200, description: "The agent's listings." })
  async listMine(@CurrentUser('id') agentId: string) {
    const rows = await this.listings.listOwn(agentId);
    return { items: rows.map(serializeListingFull) };
  }

  @Get('mine/:id')
  @Roles(Role.AGENT)
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get one of my listings (agent)',
    description:
      'Returns a single listing owned by the calling agent, including moderation fields, in any status.',
  })
  @ApiResponse({ status: 200, description: 'The listing.' })
  @ApiNotFound()
  async getMine(@CurrentUser('id') agentId: string, @Param('id') id: string) {
    // Reuse ownership-scoped read via update path guard: fetch through service.
    const listing = await this.listings.getForCaller(id, { id: agentId, role: Role.AGENT });
    return serializeListingFull(listing);
  }

  @Patch(':id')
  @Roles(Role.AGENT)
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @ApiOperation({
    summary: 'Update a listing (agent)',
    description:
      "Updates the calling agent's listing. Only provided fields change. Editing published fields of an `APPROVED` listing sends it back to `PENDING_REVIEW`.",
  })
  @ApiResponse({ status: 200, description: 'Updated listing.' })
  @ApiNotFound()
  @ApiUnprocessable()
  async update(
    @CurrentUser('id') agentId: string,
    @Param('id') id: string,
    @Body() dto: UpdateListingDto,
  ) {
    return serializeListingFull(await this.listings.update(id, agentId, dto));
  }

  @Post(':id/submit')
  @Roles(Role.AGENT)
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit a listing for review (agent)',
    description:
      'Transitions an owned listing to `PENDING_REVIEW`. Requires all required fields to be complete and at least one bound image; otherwise returns 422.',
  })
  @ApiResponse({ status: 200, description: 'Listing submitted (status PENDING_REVIEW).' })
  @ApiNotFound()
  @ApiUnprocessable()
  async submit(@CurrentUser('id') agentId: string, @Param('id') id: string) {
    return serializeListingFull(await this.listings.submitForReview(id, agentId));
  }

  @Post(':id/archive')
  @Roles(Role.AGENT)
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive a listing (agent)',
    description: 'Transitions an owned listing to `ARCHIVED`, removing it from public visibility.',
  })
  @ApiResponse({ status: 200, description: 'Listing archived (status ARCHIVED).' })
  @ApiNotFound()
  @ApiUnprocessable()
  async archive(@CurrentUser('id') agentId: string, @Param('id') id: string) {
    return serializeListingFull(await this.listings.archive(id, agentId));
  }

  // ── Admin: moderation (Req 6.8, 6.9) ───────────────────────

  @Post(':id/approve')
  @Roles(Role.ADMIN)
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve a listing (admin)',
    description:
      'Transitions a `PENDING_REVIEW` listing to `APPROVED`, recording the approving admin and timestamp. Approved listings become publicly visible. Writes an operational log entry.',
  })
  @ApiResponse({ status: 200, description: 'Listing approved (status APPROVED).' })
  @ApiNotFound()
  @ApiUnprocessable()
  async approve(@CurrentUser('id') adminId: string, @Param('id') id: string) {
    return serializeListingFull(await this.listings.approve(id, adminId));
  }

  @Post(':id/reject')
  @Roles(Role.ADMIN)
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject a listing (admin)',
    description:
      'Transitions a `PENDING_REVIEW` listing to `REJECTED` with a required reason. Writes an operational log entry.',
  })
  @ApiResponse({ status: 200, description: 'Listing rejected (status REJECTED).' })
  @ApiNotFound()
  @ApiUnprocessable()
  async reject(
    @CurrentUser('id') adminId: string,
    @Param('id') id: string,
    @Body() dto: RejectListingDto,
  ) {
    return serializeListingFull(await this.listings.reject(id, adminId, dto.reason));
  }

  // ── Public read (Req 6.12) ─────────────────────────────────

  @Get(':id')
  @Public()
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get a public listing',
    description:
      'Returns a single listing by id. Only `APPROVED` listings are visible; any other status returns 404. No authentication required.',
  })
  @ApiResponse({
    status: 200,
    description: 'The approved listing (moderation-only fields omitted).',
  })
  @ApiNotFound()
  async getPublic(@Param('id') id: string) {
    // caller = null: only APPROVED listings are visible (Req 6.12).
    const listing = await this.listings.getForCaller(id, null);
    return serializeListingPublic(listing);
  }
}
