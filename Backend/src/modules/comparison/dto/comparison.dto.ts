import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Create a comparison list (Req 12.1): name 1..100 chars. */
export class CreateComparisonDto {
  @ApiProperty({
    example: 'Sukhumvit shortlist',
    minLength: 1,
    maxLength: 100,
    description: 'Human-friendly name for the comparison list (1–100 characters).',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;
}

/** Add a member listing to a comparison list (Req 12.3, 12.4). */
export class AddMemberDto {
  @ApiProperty({
    example: 'clx9a1b2c3d4e5f6g7h8i9j0k',
    maxLength: 64,
    description:
      'Id of the approved listing to add. A missing list/listing returns 404; exceeding the per-list cap returns 422.',
  })
  @IsString()
  @MaxLength(64)
  listingId!: string;
}
