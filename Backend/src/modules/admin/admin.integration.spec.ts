import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AccountStatus, Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Admin integration tests (Req 15) against the full AppModule and real DB.
 * Skipped when the database is unreachable.
 */
describe('Admin (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  const accountIds: string[] = [];
  const tag = `admin-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const password = 'a-strong-password-123';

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
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    if (dbAvailable) {
      await prisma.operationalLog.deleteMany({ where: { actorId: { in: accountIds } } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    }
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function makeAccount(role: Role): Promise<{ id: string; token: string; email: string }> {
    const email = `${tag}-${role}-${Math.random().toString(36).slice(2)}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const acc = await prisma.account.update({
      where: { emailLower: email.toLowerCase() },
      data: { role },
    });
    accountIds.push(acc.id);
    const token = (await http().post('/auth/login').send({ email, password })).body.accessToken;
    return { id: acc.id, token, email };
  }

  it('rejects admin endpoints for non-admins with 403 (Req 5.4, 5.5)', async () => {
    if (!dbAvailable) return;
    const user = await makeAccount(Role.USER);
    const res = await http().get('/admin/accounts').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(403);
  });

  it('lists accounts with filters and cursor pagination (Req 15.1, 15.8)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    await makeAccount(Role.USER);
    await makeAccount(Role.AGENT);

    const res = await http()
      .get('/admin/accounts')
      .set('Authorization', `Bearer ${admin.token}`)
      .query({ role: 'AGENT', pageSize: 20 });
    expect(res.status).toBe(200);
    expect(res.body.pageSize).toBe(20);
    expect(res.body.items.every((a: { role: string }) => a.role === 'AGENT')).toBe(true);
  });

  it('suspends an account: revokes tokens and blocks new logins (Req 15.3)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    const victim = await makeAccount(Role.USER);

    const suspend = await http()
      .post(`/admin/accounts/${victim.id}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(suspend.status).toBe(204);

    // Existing access token is invalidated (tokenVersion bumped) (Req 15.3, 3.5).
    const afterToken = await http().get('/users/me').set('Authorization', `Bearer ${victim.token}`);
    expect(afterToken.status).toBe(401);

    // New login blocked while suspended.
    const login = await http().post('/auth/login').send({ email: victim.email, password });
    expect(login.status).toBe(401);

    const acc = await prisma.account.findUnique({ where: { id: victim.id } });
    expect(acc?.status).toBe(AccountStatus.SUSPENDED);
  });

  it('restores an account, allowing new authentication (Req 15.4)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    const victim = await makeAccount(Role.USER);
    await http()
      .post(`/admin/accounts/${victim.id}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`);

    const restore = await http()
      .post(`/admin/accounts/${victim.id}/restore`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(restore.status).toBe(204);

    const login = await http().post('/auth/login').send({ email: victim.email, password });
    expect(login.status).toBe(200); // new auth allowed (Req 15.4)
  });

  it('changes a role and records an audit log (Req 5.7, 15.7)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    const target = await makeAccount(Role.USER);

    const res = await http()
      .patch(`/admin/accounts/${target.id}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'AGENT' });
    expect(res.status).toBe(204);

    const updated = await prisma.account.findUnique({ where: { id: target.id } });
    expect(updated?.role).toBe('AGENT');

    const log = await prisma.operationalLog.findFirst({
      where: { actorId: admin.id, targetId: target.id, action: 'ROLE_CHANGE' },
    });
    expect(log).not.toBeNull();
    expect(log?.metadata).toMatchObject({ oldRole: 'USER', newRole: 'AGENT' });
  });

  it('returns dashboard stats (Req 15.5)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    const res = await http().get('/admin/stats').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.accountsByRole).toBeDefined();
    expect(res.body.listingsByStatus).toBeDefined();
    expect(typeof res.body.favorites).toBe('number');
    expect(typeof res.body.conversations).toBe('number');
  });

  it('returns trends and rejects a range over 366 days with 422 (Req 15.6)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    const ok = await http()
      .get('/admin/trends')
      .set('Authorization', `Bearer ${admin.token}`)
      .query({ from: '2026-01-01', to: '2026-01-31', group: 'daily' });
    expect(ok.status).toBe(200);
    expect(Array.isArray(ok.body.buckets)).toBe(true);

    const tooLong = await http()
      .get('/admin/trends')
      .set('Authorization', `Bearer ${admin.token}`)
      .query({ from: '2024-01-01', to: '2026-06-01', group: 'monthly' });
    expect(tooLong.status).toBe(422);
  });

  it('exports aggregated search stats without PII (Req 14.9)', async () => {
    if (!dbAvailable) return;
    const admin = await makeAccount(Role.ADMIN);
    const res = await http()
      .get('/admin/export/search-stats')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('@example.com');
    expect(serialized).not.toContain('accessToken');
    expect(res.body.byType).toBeDefined();
  });
});
