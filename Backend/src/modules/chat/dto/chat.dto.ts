import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { MESSAGE_MAX_LENGTH } from '../chat.service';

/** Start a conversation about a listing (Req 13.3). */
export class StartConversationDto {
  @ApiProperty({
    example: 'clx9a1b2c3d4e5f6g7h8i9j0k',
    maxLength: 64,
    description:
      'Id of the approved listing to start a conversation about. The listing owner becomes the agent participant.',
  })
  @IsString()
  @MaxLength(64)
  listingId!: string;
}

/** Conversation history query (cursor pagination, 50/100) (Req 13.9). */
export class HistoryQueryDto extends PaginationQueryDto {}

/** Send a message via REST (also available over WebSocket) (Req 13.5). */
export class SendMessageDto {
  @ApiProperty({
    example: 'Hi, is this unit still available for viewing this weekend?',
    minLength: 1,
    maxLength: MESSAGE_MAX_LENGTH,
    description: 'Message body (1..2000 UTF-8 characters).',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_MAX_LENGTH)
  body!: string;
}

/** Sync query for reconnect (Req 13.8). */
export class SyncQueryDto {
  @ApiProperty({
    required: false,
    example: 'clx9m1n2o3p4q5r6s7t8u9v0w',
    maxLength: 64,
    description:
      'Return only messages created after this message id. Omit to fetch from the beginning of the conversation.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  afterMessageId?: string;
}
