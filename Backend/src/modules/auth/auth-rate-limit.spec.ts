import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { AppThrottlerGuard } from '../../common/throttler/app-throttler.guard';
import {
  THROTTLE_AUTH,
  THROTTLE_CHAT,
  THROTTLE_MUTATION,
  THROTTLE_SEARCH,
} from '../../common/throttler/throttler-config.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleOAuthService } from './google/google-oauth.service';

/**
 * Verifies the auth-group rate limit: 10 requests/min/IP -> 429 with a
 * Retry-After header (Req 17.5, 17.8).
 */
describe('Auth rate limiting (e2e)', () => {
  let app: INestApplication;

  // Stubbed dependencies so this test is self-contained (no DB).
  const authStub: Partial<AuthService> = {
    login: jest.fn().mockResolvedValue({
      accessToken: 'a',
      refreshToken: 'r',
      accessTokenExpiresAt: new Date(),
      refreshTokenExpiresAt: new Date(),
    }),
  };
  const googleStub: Partial<GoogleOAuthService> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          { name: THROTTLE_AUTH, ttl: 60_000, limit: 10 },
          { name: THROTTLE_SEARCH, ttl: 60_000, limit: 60 },
          { name: THROTTLE_MUTATION, ttl: 60_000, limit: 30 },
          { name: THROTTLE_CHAT, ttl: 60_000, limit: 30 },
        ]),
      ],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authStub },
        { provide: GoogleOAuthService, useValue: googleStub },
        { provide: APP_GUARD, useClass: AppThrottlerGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('returns 429 with Retry-After after 10 requests/min from one IP (Req 17.5, 17.8)', async () => {
    const body = { email: 'rate@example.com', password: 'a-strong-password-123' };
    const server = app.getHttpServer();

    let lastStatus = 0;
    let limitedResponse: request.Response | undefined;
    // Fire 11 requests; the 11th must be blocked.
    for (let i = 0; i < 11; i++) {
      const res = await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', '203.0.113.9')
        .send(body);
      lastStatus = res.status;
      if (res.status === 429) {
        limitedResponse = res;
        break;
      }
    }

    expect(lastStatus).toBe(429);
    expect(limitedResponse).toBeDefined();
    expect(limitedResponse!.body.code).toBe('RATE_LIMITED');
    expect(limitedResponse!.headers['retry-after']).toBeDefined();
    expect(Number(limitedResponse!.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });
});
