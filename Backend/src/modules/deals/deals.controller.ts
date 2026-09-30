import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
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
  ApiConflict,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { CreateReviewDto } from './dto/deals.dto';
import { DealsService } from './deals.service';

/**
 * Deals & agent reviews (phase 2). A deal is proposed by the agent on an existing
 * conversation, confirmed by the user, and then reviewed by the user only.
 */
@ApiTags('Deals')
@Controller()
@Throttle({ [THROTTLE_MUTATION]: {} })
@SkipThrottle({ auth: true, search: true, chat: true })
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Post('conversations/:conversationId/deal')
  @Roles(Role.AGENT)
  @ApiBearerAuth(BEARER_AUTH)
  @ApiAuthErrors()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Propose closing the deal for a conversation (agent)',
    description:
      'The agent of the conversation proposes closing the sale. Creates (or re-opens) a deal in PENDING_CONFIRMATION.',
  })
  @ApiResponse({ status: 200, description: 'Deal proposed / current deal.' })
  @ApiNotFound()
  async propose(
    @CurrentUser('id') agentId: string,
    @Param('conversationId') conversationId: string,
  ) {
    return this.deals.propose(conversationId, agentId);
  }

  @Get('conversations/:conversationId/deal')
  @ApiBearerAuth(BEARER_AUTH)
  @ApiAuthErrors()
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get the deal for a conversation (participant)',
    description: 'Returns the deal tied to the conversation, or null if none exists.',
  })
  @ApiResponse({ status: 200, description: 'The deal, or null.' })
  @ApiNotFound()
  async getForConversation(
    @CurrentUser('id') accountId: string,
    @Param('conversationId') conversationId: string,
  ) {
    return this.deals.getForConversation(conversationId, accountId);
  }

  @Post('deals/:id/confirm')
  @ApiBearerAuth(BEARER_AUTH)
  @ApiAuthErrors()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm the deal is completed (user)',
    description: 'The user in the deal confirms completion, unlocking the ability to review.',
  })
  @ApiResponse({ status: 200, description: 'Deal completed.' })
  @ApiNotFound()
  @ApiUnprocessable()
  async confirm(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.deals.confirm(id, userId);
  }

  @Post('deals/:id/cancel')
  @ApiBearerAuth(BEARER_AUTH)
  @ApiAuthErrors()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel a pending deal (participant)',
    description: 'Either participant may cancel a deal that has not been completed.',
  })
  @ApiResponse({ status: 200, description: 'Deal cancelled.' })
  @ApiNotFound()
  @ApiUnprocessable()
  async cancel(@CurrentUser('id') accountId: string, @Param('id') id: string) {
    return this.deals.cancel(id, accountId);
  }

  @Post('deals/:id/review')
  @ApiBearerAuth(BEARER_AUTH)
  @ApiAuthErrors()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Review the agent for a completed deal (user)',
    description:
      'Only the deal’s user may review, only after COMPLETED, and only once per deal. Agents cannot review themselves.',
  })
  @ApiResponse({ status: 201, description: 'Review created.' })
  @ApiNotFound()
  @ApiUnprocessable()
  @ApiConflict()
  async review(
    @CurrentUser('id') reviewerId: string,
    @Param('id') id: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.deals.review(id, reviewerId, dto.rating, dto.comment);
  }

  @Get('agents/:agentId/rating')
  @Public()
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get an agent’s aggregate rating (public)',
    description: 'Returns the average rating (null if none) and the review count.',
  })
  @ApiResponse({ status: 200, description: 'Aggregate rating.' })
  async rating(@Param('agentId') agentId: string) {
    return this.deals.getAgentRating(agentId);
  }

  @Get('agents/:agentId/reviews')
  @Public()
  @SkipThrottle()
  @ApiOperation({
    summary: 'List an agent’s recent reviews (public)',
    description: 'Returns up to 50 recent reviews for the agent.',
  })
  @ApiResponse({ status: 200, description: 'Recent reviews.' })
  async reviews(@Param('agentId') agentId: string) {
    return { items: await this.deals.listAgentReviews(agentId) };
  }
}
