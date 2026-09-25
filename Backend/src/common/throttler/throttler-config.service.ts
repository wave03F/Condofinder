import { ThrottlerModuleOptions, ThrottlerOptionsFactory } from '@nestjs/throttler';
import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';

/**
 * Named rate-limit buckets (Req 17.5-7, 13.14). Endpoints opt into a bucket via
 * @Throttle({ <name>: {} }); each window is 60 seconds.
 */
export const THROTTLE_AUTH = 'auth';
export const THROTTLE_SEARCH = 'search';
export const THROTTLE_MUTATION = 'mutation';
export const THROTTLE_CHAT = 'chat';

const MINUTE_MS = 60_000;

@Injectable()
export class ThrottlerConfigService implements ThrottlerOptionsFactory {
  constructor(private readonly config: AppConfigService) {}

  createThrottlerOptions(): ThrottlerModuleOptions {
    const limits = this.config.rateLimits;
    // Relax limits under test so multi-request integration flows are not
    // throttled; dedicated tests verify throttling with explicit limits.
    const isTest = this.config.nodeEnv === 'test';
    const scale = isTest ? 100_000 : 1;
    return {
      throttlers: [
        { name: THROTTLE_AUTH, ttl: MINUTE_MS, limit: limits.authPerMin * scale }, // 10/min (Req 17.5)
        { name: THROTTLE_SEARCH, ttl: MINUTE_MS, limit: limits.searchPerMin * scale }, // 60/min (Req 17.6)
        { name: THROTTLE_MUTATION, ttl: MINUTE_MS, limit: limits.mutationPerMin * scale }, // 30/min (Req 17.7)
        { name: THROTTLE_CHAT, ttl: MINUTE_MS, limit: limits.chatPerMin * scale }, // 30/min (Req 13.14)
      ],
    };
  }
}
