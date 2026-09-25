import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../common/auth/public.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';

const DB_TIMEOUT_MS = 5000; // ready within 5s (Req 19.3, 19.4)

/**
 * Health endpoint (Req 19.2-19.4). Checks process liveness and PostgreSQL
 * connectivity within 5 seconds. On DB failure it reports not-ready (503)
 * without exposing the connection string or any internal detail (Req 19.4).
 */
@ApiTags('Health')
@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary: 'Readiness check',
    description:
      'Reports process liveness and PostgreSQL connectivity (checked within 5 seconds). Returns 200 with `status: ready` when the database is reachable, or 503 with `status: not_ready` otherwise — no connection string or internal detail is leaked.',
  })
  @ApiResponse({ status: 200, description: 'Ready — process up and database reachable.' })
  @ApiResponse({ status: 503, description: 'Not ready — database unreachable within the timeout.' })
  async check(@Res({ passthrough: true }) res: Response) {
    const dbOk = await this.checkDatabaseWithTimeout();
    if (dbOk) {
      // Process is running and PostgreSQL is reachable (Req 19.3).
      return { status: 'ready', checks: { process: 'up', database: 'up' } };
    }
    // Not ready — no connection string or internal detail leaked (Req 19.4).
    res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status: 'not_ready', checks: { process: 'up', database: 'down' } };
  }

  private async checkDatabaseWithTimeout(): Promise<boolean> {
    const timeout = new Promise<boolean>((resolve) => {
      const t = setTimeout(() => resolve(false), DB_TIMEOUT_MS);
      t.unref?.();
    });
    return Promise.race([this.prisma.isHealthy(), timeout]);
  }
}
