import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import type { Request } from 'express';
import { AppError } from '../errors/app-error';
import { AuthenticatedUser } from '../../modules/auth/auth.types';

/**
 * ThrottlerGuard that:
 *  - Keys limits by the authenticated account id when present, else the client
 *    IP (Req 17.6 "per account or IP", Req 17.7 "per account").
 *  - Surfaces violations as the canonical 429 RATE_LIMITED error with a
 *    Retry-After header (Req 17.8, 13.15).
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request & { user?: AuthenticatedUser }): Promise<string> {
    if (req.user?.id) {
      return `account:${req.user.id}`;
    }
    const ip = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
    return `ip:${ip}`;
  }

  protected async throwThrottlingException(
    _context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const retryAfter = Math.max(1, Math.ceil(throttlerLimitDetail.timeToBlockExpire));
    throw AppError.rateLimited(retryAfter);
  }
}
