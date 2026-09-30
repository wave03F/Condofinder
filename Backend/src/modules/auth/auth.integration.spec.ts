import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppConfigModule } from '../../common/config/app-config.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleOAuthService } from './google/google-oauth.service';
import { GOOGLE_TOKEN_VERIFIER } from './google/google.types';
import { LoginThrottleService } from './login-throttle.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

/**
 * Integration tests for the auth flow (Req 2, 3, 17.11-12) against the real
 * database. Skipped automatically when the database is unreachable.
 */
describe('Auth (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;

  const password = 'a-strong-password-123';
  const email = () => `auth-it-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

  beforeAll(async () => {
    const probe = new PrismaService();
    try {
      await probe.$connect();
      dbAvailable = true;
    } catch {
      dbAvailable = false;
    } finally {
      await probe.$disconnect();
    }
    if (!dbAvailable) {
      return;
    }

    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule, JwtModule.register({})],
      controllers: [AuthController],
      providers: [
        PasswordService,
        TokenService,
        LoginThrottleService,
        AuthService,
        GoogleOAuthService,
        {
          provide: GOOGLE_TOKEN_VERIFIER,
          useValue: {
            verify: async () => ({ providerId: 'x', email: null, emailVerified: false }),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(json({ limit: 1048576 }));
    app.useGlobalInterceptors(new RequestIdInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  const http = () => request(app.getHttpServer());

  it('registers a new user account with role USER (Req 2.1)', async () => {
    if (!dbAvailable) return;
    const e = email();
    const res = await http().post('/auth/register').send({ email: e, password });
    expect(res.status).toBe(201);
    expect(res.body.role).toBe('USER');
    expect(res.body.email).toBe(e);
    expect(res.body.passwordHash).toBeUndefined();
  });

  it('allows self-registering as AGENT', async () => {
    if (!dbAvailable) return;
    const e = email();
    const res = await http().post('/auth/register').send({ email: e, password, role: 'AGENT' });
    expect(res.status).toBe(201);
    expect(res.body.role).toBe('AGENT');
  });

  it('rejects self-registering as ADMIN (privilege escalation guard)', async () => {
    if (!dbAvailable) return;
    const e = email();
    const res = await http().post('/auth/register').send({ email: e, password, role: 'ADMIN' });
    // Blocked by DTO validation (role must be USER or AGENT); the global filter
    // normalizes ValidationPipe errors to 422.
    expect(res.status).toBe(422);
    // The account must not have been created.
    const login = await http().post('/auth/login').send({ email: e, password });
    expect(login.status).toBe(401);
  });

  it('rejects duplicate email case-insensitively with 409 (Req 2.2)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });
    const res = await http().post('/auth/register').send({ email: e.toUpperCase(), password });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('rejects a password shorter than 12 chars with 422 (Req 2.3)', async () => {
    if (!dbAvailable) return;
    const res = await http().post('/auth/register').send({ email: email(), password: 'short' });
    expect(res.status).toBe(422);
  });

  it('logs in with valid credentials and issues tokens (Req 2.5)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });
    const res = await http().post('/auth/login').send({ email: e, password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
  });

  it('returns the same generic error for unknown email and wrong password (Req 2.6)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });

    const unknown = await http().post('/auth/login').send({ email: email(), password });
    const wrong = await http()
      .post('/auth/login')
      .send({ email: e, password: 'wrong-password-000' });

    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.message).toBe(wrong.body.message);
    expect(unknown.body.code).toBe(wrong.body.code);
  });

  it('rotates the refresh token and rejects the old one; reuse revokes the family (Req 3.1, 3.2)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });
    const login = await http().post('/auth/login').send({ email: e, password });
    const firstRefresh = login.body.refreshToken as string;

    // Rotate once — get a new refresh token.
    const rotated = await http().post('/auth/refresh').send({ refreshToken: firstRefresh });
    expect(rotated.status).toBe(200);
    const secondRefresh = rotated.body.refreshToken as string;
    expect(secondRefresh).not.toBe(firstRefresh);

    // Reuse the old (now rotated) token -> 401 and family revoked (Req 3.2).
    const reuse = await http().post('/auth/refresh').send({ refreshToken: firstRefresh });
    expect(reuse.status).toBe(401);

    // The second (valid) token is now also revoked because the family was killed.
    const afterReuse = await http().post('/auth/refresh').send({ refreshToken: secondRefresh });
    expect(afterReuse.status).toBe(401);
  });

  it('logout revokes the family so the refresh token no longer works (Req 2.7)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });
    const login = await http().post('/auth/login').send({ email: e, password });
    const refreshToken = login.body.refreshToken as string;

    const logout = await http().post('/auth/logout').send({ refreshToken });
    expect(logout.status).toBe(204);

    const res = await http().post('/auth/refresh').send({ refreshToken });
    expect(res.status).toBe(401);
  });

  it('access tokens verify and reflect account tokenVersion (Req 3.3, 3.5)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });
    const login = await http().post('/auth/login').send({ email: e, password });

    const tokenService = app.get(TokenService);
    const principal = await tokenService.verifyAccessToken(login.body.accessToken);
    expect(principal.role).toBe('USER');

    // Bump tokenVersion (simulating password change / suspend) -> token invalid.
    await prisma.account.update({
      where: { emailLower: e.toLowerCase() },
      data: { tokenVersion: { increment: 1 } },
    });
    await expect(tokenService.verifyAccessToken(login.body.accessToken)).rejects.toBeDefined();
  });

  it('locks out after 10 failed attempts within the window (Req 17.11, 17.12)', async () => {
    if (!dbAvailable) return;
    const e = email();
    await http().post('/auth/register').send({ email: e, password });

    // 10 wrong-password attempts.
    for (let i = 0; i < 10; i++) {
      await http().post('/auth/login').send({ email: e, password: 'definitely-wrong-1' });
    }

    // Even the CORRECT password is now rejected with the same generic message.
    const locked = await http().post('/auth/login').send({ email: e, password });
    expect(locked.status).toBe(401);
    expect(locked.body.message).toBe('Invalid email or password');
  });
});
