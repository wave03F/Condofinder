import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiConflict,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { AdminService } from './admin.service';
import {
  ChangeRoleDto,
  ListAccountsQueryDto,
  ListListingsQueryDto,
  StatsQueryDto,
  TrendsQueryDto,
} from './dto/admin.dto';

/**
 * Admin endpoints (Req 15). All require role ADMIN (enforced by RolesGuard).
 * Mutations use the mutation rate-limit bucket (Req 17.7).
 */
@ApiTags('Admin')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('admin')
@Roles(Role.ADMIN)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('accounts')
  @SkipThrottle()
  @ApiOperation({
    summary: 'List accounts',
    description:
      'Returns a paginated list of accounts with optional role, status, email, and created-date filters.',
  })
  @ApiResponse({ status: 200, description: 'A page of accounts.' })
  async listAccounts(@Query() query: ListAccountsQueryDto) {
    return this.admin.listAccounts(query);
  }

  @Get('listings')
  @SkipThrottle()
  @ApiOperation({
    summary: 'List listings',
    description:
      'Returns a paginated list of listings with optional status, owner, and created/updated-date filters.',
  })
  @ApiResponse({ status: 200, description: 'A page of listings.' })
  async listListings(@Query() query: ListListingsQueryDto) {
    return this.admin.listListings(query);
  }

  @Post('accounts/:id/suspend')
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Suspend an account',
    description:
      'Sets the account status to SUSPENDED and writes an operational log entry. Idempotent.',
  })
  @ApiResponse({ status: 204, description: 'Account suspended.' })
  @ApiNotFound()
  @ApiConflict()
  async suspend(@CurrentUser('id') adminId: string, @Param('id') id: string): Promise<void> {
    await this.admin.suspend(adminId, id);
  }

  @Post('accounts/:id/restore')
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Restore an account',
    description:
      'Sets a suspended account back to ACTIVE and writes an operational log entry. Idempotent.',
  })
  @ApiResponse({ status: 204, description: 'Account restored.' })
  @ApiNotFound()
  @ApiConflict()
  async restore(@CurrentUser('id') adminId: string, @Param('id') id: string): Promise<void> {
    await this.admin.restore(adminId, id);
  }

  @Patch('accounts/:id/role')
  @Throttle({ [THROTTLE_MUTATION]: {} })
  @SkipThrottle({ auth: true, search: true, chat: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Change an account's role",
    description:
      'Assigns a new role to the account and writes an operational log entry. Demoting the last remaining admin is rejected with 409.',
  })
  @ApiResponse({ status: 204, description: 'Role changed.' })
  @ApiNotFound()
  @ApiConflict()
  @ApiUnprocessable()
  async changeRole(
    @CurrentUser('id') adminId: string,
    @Param('id') id: string,
    @Body() dto: ChangeRoleDto,
  ): Promise<void> {
    await this.admin.changeRole(adminId, id, dto.role);
  }

  @Get('stats')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get dashboard statistics',
    description:
      'Returns aggregate dashboard statistics for the given date range (defaults applied when omitted).',
  })
  @ApiResponse({ status: 200, description: 'Dashboard statistics.' })
  async stats(@Query() query: StatsQueryDto) {
    return this.admin.stats(query);
  }

  @Get('trends')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get trend series',
    description:
      'Returns time-bucketed trend data for the given range and grouping. The range is required and capped at 366 days.',
  })
  @ApiResponse({ status: 200, description: 'Trend series.' })
  @ApiUnprocessable()
  async trends(@Query() query: TrendsQueryDto) {
    return this.admin.trends(query);
  }

  @Get('export/search-stats')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Export search statistics',
    description: 'Exports aggregated search statistics for the given date range.',
  })
  @ApiResponse({ status: 200, description: 'Exported search statistics.' })
  async exportSearchStats(@Query() query: StatsQueryDto) {
    return this.admin.exportSearchStats(query);
  }
}
