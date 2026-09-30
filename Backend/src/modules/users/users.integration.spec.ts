import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Integration tests for the Users module and global JwtAuthGuard (Req 5.2, 5.6,
 * 3.5, 4.8) using the full AppModule. Skipped when the database is unreachable.
 */
describe('Users + auth guard (integration)', () => {
  let app: INestApplication;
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

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(json({ limit: 1048576 }));
    app.useGlobalInterceptors(new RequestIdInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function registerAndLogin(): Promise<{
    email: string;
    accessToken: string;
    refreshToken: string;
  }> {
    const email = `users-it-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const login = await http().post('/auth/login').send({ email, password });
    return { email, accessToken: login.body.accessToken, refreshToken: login.body.refreshToken };
  }

  it('rejects unauthenticated access to a protected route with 401 (Req 5.6)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/users/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('rejects a malformed/invalid bearer token with 401 (Req 3.3)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/users/me').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });

  it('returns the profile for an authenticated user (Req 5.2)', async () => {
    if (!dbAvailable) return;
    const { email, accessToken } = await registerAndLogin();
    const res = await http().get('/users/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(email);
    expect(res.body.role).toBe('USER');
    expect(res.body.hasPassword).toBe(true);
    expect(res.body.passwordHash).toBeUndefined();
  });

  it('lets a user switch USER<->AGENT via /users/me/role but rejects ADMIN', async () => {
    if (!dbAvailable) return;
    const { accessToken } = await registerAndLogin();

    const toAgent = await http()
      .patch('/users/me/role')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: 'AGENT' });
    expect(toAgent.status).toBe(200);
    expect(toAgent.body.role).toBe('AGENT');

    const toUser = await http()
      .patch('/users/me/role')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: 'USER' });
    expect(toUser.status).toBe(200);
    expect(toUser.body.role).toBe('USER');

    // ADMIN is rejected by validation (422) — no privilege escalation.
    const toAdmin = await http()
      .patch('/users/me/role')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: 'ADMIN' });
    expect(toAdmin.status).toBe(422);
  });

  it('changes password and revokes the old session (Req 3.5)', async () => {
    if (!dbAvailable) return;
    const { accessToken, refreshToken } = await registerAndLogin();
    const newPassword = 'another-strong-pass-456';

    const change = await http()
      .patch('/users/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: password, newPassword });
    expect(change.status).toBe(204);

    // Old refresh token must be revoked (family killed) (Req 3.5).
    const refresh = await http().post('/auth/refresh').send({ refreshToken });
    expect(refresh.status).toBe(401);

    // Old access token must be invalidated (tokenVersion bumped) (Req 3.5).
    const afterChange = await http().get('/users/me').set('Authorization', `Bearer ${accessToken}`);
    expect(afterChange.status).toBe(401);
  });

  it('rejects change password with a wrong current password (422)', async () => {
    if (!dbAvailable) return;
    const { accessToken } = await registerAndLogin();
    const res = await http()
      .patch('/users/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'totally-wrong-000', newPassword: 'another-strong-pass-456' });
    expect(res.status).toBe(422);
  });

  it('updates the profile email and rejects a conflicting email (409)', async () => {
    if (!dbAvailable) return;
    const { accessToken } = await registerAndLogin();
    const other = await registerAndLogin();

    const newEmail = `updated-${uniq()}@example.com`;
    const ok = await http()
      .patch('/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: newEmail });
    expect(ok.status).toBe(200);
    expect(ok.body.email).toBe(newEmail);

    const conflict = await http()
      .patch('/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: other.email });
    expect(conflict.status).toBe(409);
  });

  it('rejects unlinking Google when it is the only sign-in method is not applicable here; password account has no google link (404)', async () => {
    if (!dbAvailable) return;
    const { accessToken } = await registerAndLogin();
    // A fresh password account has no linked Google identity -> 404.
    const res = await http()
      .delete('/users/me/google')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(404);
  });
});
