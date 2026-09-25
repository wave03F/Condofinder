import { ApiProperty } from '@nestjs/swagger';
import { ErrorCode } from '../errors/error-code.enum';

/**
 * Canonical error response returned by every endpoint (Req 16.4). Produced by
 * the GlobalExceptionFilter; documented here as a reusable schema so clients can
 * handle all failures uniformly.
 */
export class ErrorResponse {
  @ApiProperty({
    enum: ErrorCode,
    example: ErrorCode.VALIDATION_FAILED,
    description: 'Stable, machine-readable error code (see the ErrorCode enum).',
  })
  code!: ErrorCode;

  @ApiProperty({
    example: 'Validation failed',
    description: 'Human-readable summary, safe to display. Never contains secrets or stack traces.',
  })
  message!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { email: 'email must be a valid email address' },
    description:
      'Per-field validation messages, keyed by field name. Empty {} for non-validation errors.',
  })
  fieldErrors!: Record<string, string>;

  @ApiProperty({
    example: '9f1c2d3e-4b5a-6789-abcd-ef0123456789',
    description: 'Correlation id echoed in the x-request-id response header for support/debugging.',
  })
  requestId!: string;

  @ApiProperty({
    example: '2026-09-23T07:11:05.221Z',
    description: 'ISO-8601 timestamp of when the error was produced.',
  })
  timestamp!: string;
}
