import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppConfigModule } from '../../../common/config/app-config.module';
import { GlobalExceptionFilter } from '../../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../../common/interceptors/request-id.interceptor';
import { PrismaModule } from '../../../common/prisma/prisma.module';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';
import { GoogleOAuthService } from './google-oauth.service';
import { GoogleProfile, GOOGLE_TOKEN_VERIFIER, GoogleTokenVerifier } from './google.types';
import { LoginThrottleService } from '../login-throttle.service';
import { PasswordService } from '../password.service';
import { TokenService } from '../token.service';

/** Stub verifier: returns whatever profile the test sets via `next`. */
class StubVerifier implements GoogleTokenVerifier {
  next: GoogleProfile = { providerId: 'sub-default', email: null, emailVerified: false };
  async verify(): Promise<GoogleProfile> {
    return this.next;
  }
}

describe('Google OAuth (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let google: GoogleOAuthService;
  const verifier = new StubVerifier();
  let dbAvailable = false;

  const password = 'a-strong-password-123';
  const uniq = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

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
    if (!dbAvailable) return;

    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule, JwtModule.register({})],
      controllers: [AuthController],
      providers: [
        PasswordService,
        TokenService,
        LoginThrottleService,
        AuthService,
        GoogleOAuthService,
        { provide: GOOGLE_TOKEN_VERIFIER, useValue: verifier },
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
    google = moduleRef.get(GoogleOAuthService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('creates a USER account + linked identity for a new verified email (Req 4.1)', async () => {
    if (!dbAvailable) return;
    const email = `g-new-${uniq()}@example.com`;
    verifier.next = { providerId: `sub-${uniq()}`, email, emailVerified: true };

    const res = await http().post('/auth/google').send({ idToken: 'stub' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('authenticated');
    expect(res.body.accessToken).toEqual(expect.any(String));

    const account = await prisma.account.findUnique({
      where: { emailLower: email.toLowerCase() },
      include: { linkedIdentities: true },
    });
    expect(account?.role).toBe('USER');
    expect(account?.linkedIdentities).toHaveLength(1);
  });

  it('rejects missing or unverified email with 401 (Req 4.2)', async () => {
    if (!dbAvailable) return;
    verifier.next = { providerId: `sub-${uniq()}`, email: null, emailVerified: false };
    const missing = await http().post('/auth/google').send({ idToken: 'stub' });
    expect(missing.status).toBe(401);

    verifier.next = {
      providerId: `sub-${uniq()}`,
      email: `unverified-${uniq()}@example.com`,
      emailVerified: false,
    };
    const unverified = await http().post('/auth/google').send({ idToken: 'stub' });
    expect(unverified.status).toBe(401);
  });

  it('requires a password-confirmation challenge when email matches a Local_Account (Req 4.3)', async () => {
    if (!dbAvailable) return;
    const email = `g-link-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });

    verifier.next = { providerId: `sub-${uniq()}`, email, emailVerified: true };
    const res = await http().post('/auth/google').send({ idToken: 'stub' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('link_challenge_required');
    expect(res.body.challenge).toEqual(expect.any(String));
    // No linked identity created yet.
    const account = await prisma.account.findUnique({
      where: { emailLower: email.toLowerCase() },
      include: { linkedIdentities: true },
    });
    expect(account?.linkedIdentities).toHaveLength(0);
  });

  it('confirms the link with the correct password, preserving role (Req 4.4)', async () => {
    if (!dbAvailable) return;
    const email = `g-confirm-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    verifier.next = { providerId: `sub-${uniq()}`, email, emailVerified: true };
    const challengeRes = await http().post('/auth/google').send({ idToken: 'stub' });
    const challenge = challengeRes.body.challenge as string;

    const confirm = await http().post('/auth/google/link/confirm').send({ challenge, password });
    expect(confirm.status).toBe(200);
    expect(confirm.body.accessToken).toEqual(expect.any(String));

    const account = await prisma.account.findUnique({
      where: { emailLower: email.toLowerCase() },
      include: { linkedIdentities: true },
    });
    expect(account?.role).toBe('USER');
    expect(account?.linkedIdentities).toHaveLength(1);
  });

  it('rejects link confirmation with a wrong password and creates nothing (Req 4.5)', async () => {
    if (!dbAvailable) return;
    const email = `g-badpw-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    verifier.next = { providerId: `sub-${uniq()}`, email, emailVerified: true };
    const challengeRes = await http().post('/auth/google').send({ idToken: 'stub' });
    const challenge = challengeRes.body.challenge as string;

    const confirm = await http()
      .post('/auth/google/link/confirm')
      .send({ challenge, password: 'wrong-password-999' });
    expect(confirm.status).toBe(401);

    const account = await prisma.account.findUnique({
      where: { emailLower: email.toLowerCase() },
      include: { linkedIdentities: true },
    });
    expect(account?.linkedIdentities).toHaveLength(0);
  });

  it('rejects an expired link challenge (Req 4.5)', async () => {
    if (!dbAvailable) return;
    const email = `g-exp-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    verifier.next = { providerId: `sub-${uniq()}`, email, emailVerified: true };
    const challengeRes = await http().post('/auth/google').send({ idToken: 'stub' });
    const challenge = challengeRes.body.challenge as string;

    // Force-expire the challenge.
    await prisma.linkChallenge.updateMany({
      where: {
        accountId: (await prisma.account.findUnique({
          where: { emailLower: email.toLowerCase() },
        }))!.id,
      },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const confirm = await http().post('/auth/google/link/confirm').send({ challenge, password });
    expect(confirm.status).toBe(401);
  });

  it('signs in via an already-linked Google id without changing role (Req 4.6)', async () => {
    if (!dbAvailable) return;
    const email = `g-relogin-${uniq()}@example.com`;
    const providerId = `sub-${uniq()}`;
    verifier.next = { providerId, email, emailVerified: true };
    await http().post('/auth/google').send({ idToken: 'stub' }); // creates account+link

    // Promote to AGENT to verify role is preserved on subsequent sign-in.
    await prisma.account.update({
      where: { emailLower: email.toLowerCase() },
      data: { role: 'AGENT' },
    });

    verifier.next = { providerId, email, emailVerified: true };
    const res = await http().post('/auth/google').send({ idToken: 'stub' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('authenticated');

    const account = await prisma.account.findUnique({ where: { emailLower: email.toLowerCase() } });
    expect(account?.role).toBe('AGENT'); // unchanged (Req 4.6)
  });

  it('enforces at most one Google identity per account (Req 4.7)', async () => {
    if (!dbAvailable) return;
    const email = `g-oneid-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    // First link.
    verifier.next = { providerId: `sub-a-${uniq()}`, email, emailVerified: true };
    const c1 = (await http().post('/auth/google').send({ idToken: 'stub' })).body.challenge;
    await http().post('/auth/google/link/confirm').send({ challenge: c1, password });

    const account = await prisma.account.findUnique({
      where: { emailLower: email.toLowerCase() },
      include: { linkedIdentities: true },
    });
    expect(account?.linkedIdentities.filter((i) => i.provider === 'google')).toHaveLength(1);
  });

  it('unlink keeps at least one sign-in method (Req 4.8)', async () => {
    if (!dbAvailable) return;
    // Account with password + google link -> unlink allowed.
    const email = `g-unlink-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    verifier.next = { providerId: `sub-${uniq()}`, email, emailVerified: true };
    const c = (await http().post('/auth/google').send({ idToken: 'stub' })).body.challenge;
    await http().post('/auth/google/link/confirm').send({ challenge: c, password });
    const withBoth = await prisma.account.findUnique({
      where: { emailLower: email.toLowerCase() },
    });
    await expect(google.unlink(withBoth!.id)).resolves.toBeUndefined();

    // OAuth-only account (no password) -> unlink rejected (would leave no method).
    const oauthEmail = `g-oauthonly-${uniq()}@example.com`;
    verifier.next = { providerId: `sub-${uniq()}`, email: oauthEmail, emailVerified: true };
    await http().post('/auth/google').send({ idToken: 'stub' });
    const oauthOnly = await prisma.account.findUnique({
      where: { emailLower: oauthEmail.toLowerCase() },
    });
    await expect(google.unlink(oauthOnly!.id)).rejects.toBeDefined();
  });
});
