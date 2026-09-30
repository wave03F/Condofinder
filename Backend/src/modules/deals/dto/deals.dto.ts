import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** Payload for reviewing the agent after a completed deal. */
export class CreateReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5, description: 'Star rating, 1–5.' })
  @IsInt()
  @Min(1, { message: 'rating must be between 1 and 5' })
  @Max(5, { message: 'rating must be between 1 and 5' })
  rating!: number;

  @ApiPropertyOptional({
    maxLength: 2000,
    example: 'Very responsive and helpful throughout.',
    description: 'Optional free-text comment.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
