import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth/public.decorator';
import { ApiBadRequest } from '../../common/swagger/api-error-responses.decorator';
import { AppError } from '../../common/errors/app-error';
import { ValueScoreService } from '../comparison/value-score.service';

const API_VERSION = 'v1'; // Req 1.6

// Retention policy (Assumption 7, Req 14.10).
const RETENTION = {
  searchLogDays: 180,
  chatMessageDays: 365,
  operationalLogDays: 30,
  ipAddressDays: 30,
  accountDeletionDays: 30,
};

// Capabilities explicitly outside this version's scope (Req 20.5).
const OUT_OF_SCOPE = [
  'AI recommendation',
  'LLM natural-language parsing',
  'chatbot',
  'generative content',
  'predictive pricing',
];

/**
 * System information and scope endpoints (Req 1.6, 14.10, 19.10, 20.3-20.5).
 * Public and read-only. Requests for out-of-scope AI/LLM capabilities are
 * explicitly rejected as OUT_OF_SCOPE (Req 20.3, 20.4).
 */
@ApiTags('System')
@Controller('system')
@Public()
@SkipThrottle()
export class SystemController {
  constructor(private readonly valueScore: ValueScoreService) {}

  @Get('info')
  @ApiOperation({
    summary: 'Get system information',
    description:
      'Returns the API version, data-retention policy, SLA disclaimer, the out-of-scope capability list, and the deterministic Value Score formula version, weights, and normalization. Public and read-only.',
  })
  @ApiResponse({ status: 200, description: 'System information.' })
  info() {
    return {
      apiVersion: API_VERSION, // Req 1.6
      retention: RETENTION, // Req 14.10
      sla: {
        // Portfolio_Demo has no SLA; availability depends on free-tier limits (Req 19.10).
        hasSla: false,
        note: 'Portfolio demo: no SLA; availability is best-effort within free-tier limits. Cold start up to 60s.',
      },
      outOfScope: OUT_OF_SCOPE, // Req 20.5
      valueScore: {
        formulaVersion: this.valueScore.formulaVersion, // Req 12.8
        weights: this.valueScore.weights,
        normalization: this.valueScore.normalization,
      },
    };
  }

  /** Natural-language search parsing is out of scope for this version (Req 20.3). */
  @Post('nl-search')
  @HttpCode(HttpStatus.BAD_REQUEST)
  @ApiOperation({
    summary: 'Natural-language search (out of scope)',
    description:
      'Always rejected: LLM natural-language query parsing is explicitly out of scope for this deterministic version. Returns 400 with an OUT_OF_SCOPE error.',
  })
  @ApiResponse({ status: 400, description: 'Out of scope; the request is rejected.' })
  @ApiBadRequest()
  nlSearch(): never {
    throw AppError.outOfScope(
      'Natural-language query parsing with an LLM is out of scope for this version',
    );
  }

  /** Personalized AI recommendations are out of scope for this version (Req 20.4). */
  @Post('recommendations')
  @HttpCode(HttpStatus.BAD_REQUEST)
  @ApiOperation({
    summary: 'AI recommendations (out of scope)',
    description:
      'Always rejected: AI/ML personalized recommendations are explicitly out of scope for this deterministic version. Returns 400 with an OUT_OF_SCOPE error.',
  })
  @ApiResponse({ status: 400, description: 'Out of scope; the request is rejected.' })
  @ApiBadRequest()
  recommendations(): never {
    throw AppError.outOfScope(
      'AI/ML personalized recommendations are out of scope for this version',
    );
  }
}
