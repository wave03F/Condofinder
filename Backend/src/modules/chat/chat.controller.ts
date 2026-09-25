import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_CHAT } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiForbidden,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { ChatService } from './chat.service';
import {
  HistoryQueryDto,
  SendMessageDto,
  StartConversationDto,
  SyncQueryDto,
} from './dto/chat.dto';

/**
 * Chat REST endpoints (Req 13): start conversation, history, send, sync, read.
 * The realtime path is the WebSocket gateway; these mirror it for clients that
 * prefer REST or need history (Req 13.9, 13.13). Participant checks yield 403
 * for non-participants (Req 13.12).
 */
@ApiTags('Chat')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post()
  @Roles(Role.USER)
  @Throttle({ [THROTTLE_CHAT]: {} })
  @SkipThrottle({ auth: true, search: true, mutation: true })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Start a conversation about a listing',
    description:
      'Creates (or returns the existing) conversation between the calling user and the listing owner (agent) for the given listing. Only users may start conversations.',
  })
  @ApiResponse({ status: 201, description: 'Conversation created or already exists.' })
  @ApiNotFound()
  @ApiUnprocessable()
  async start(@CurrentUser('id') userId: string, @Body() dto: StartConversationDto) {
    const conv = await this.chat.startConversation(userId, dto.listingId);
    return { id: conv.id, userId: conv.userId, agentId: conv.agentId, listingId: conv.listingId };
  }

  @Get(':id/messages')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get conversation history',
    description:
      'Returns messages for a conversation using opaque cursor pagination. Only participants of the conversation may read its history (non-participants get 403).',
  })
  @ApiResponse({ status: 200, description: 'A page of messages with a next cursor.' })
  @ApiForbidden()
  @ApiNotFound()
  async history(
    @CurrentUser('id') accountId: string,
    @Param('id') id: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.chat.history(id, accountId, query.cursor, query.pageSize);
  }

  @Post(':id/messages')
  @Throttle({ [THROTTLE_CHAT]: {} })
  @SkipThrottle({ auth: true, search: true, mutation: true })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Send a message (REST)',
    description:
      'Persists a message in the conversation and returns the stored message with its server id and timestamp. Only participants may send messages (non-participants get 403). Also available over WebSocket.',
  })
  @ApiResponse({ status: 201, description: 'Message persisted.' })
  @ApiForbidden()
  @ApiNotFound()
  @ApiUnprocessable()
  async send(
    @CurrentUser('id') accountId: string,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chat.sendMessage(id, accountId, dto.body);
  }

  @Get(':id/sync')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Sync messages after reconnect',
    description:
      'Returns messages created after the given message id, used to catch up after a WebSocket reconnect. Only participants may sync (non-participants get 403).',
  })
  @ApiResponse({ status: 200, description: 'Messages created after the given id.' })
  @ApiForbidden()
  @ApiNotFound()
  async sync(
    @CurrentUser('id') accountId: string,
    @Param('id') id: string,
    @Query() query: SyncQueryDto,
  ) {
    return { messages: await this.chat.messagesAfter(id, accountId, query.afterMessageId ?? null) };
  }

  @Post(':id/read')
  @Throttle({ [THROTTLE_CHAT]: {} })
  @SkipThrottle({ auth: true, search: true, mutation: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Mark a conversation as read',
    description:
      "Updates the calling participant's read receipt (lastReadAt) for the conversation. Only participants may mark read (non-participants get 403).",
  })
  @ApiResponse({ status: 204, description: 'Read receipt updated.' })
  @ApiForbidden()
  @ApiNotFound()
  async read(@CurrentUser('id') accountId: string, @Param('id') id: string): Promise<void> {
    await this.chat.markRead(id, accountId);
  }
}
