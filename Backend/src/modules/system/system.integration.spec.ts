import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * System info, Health, and Quota integration tests (Req 1.6, 14.10, 19.2-19.4,
 * 19.8-19.10, 10.8, 20.3-20.5). Skipped when the database is unreachable.
 */
describe('System / Health / Quota (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let agentId: string;
  const accountIds: string[] = [];
  const tag = `sys-${Date.now()}-${Math.random().toString(36).slice(2)}`;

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

    const agent = await prisma.account.create({
      data: {
        email: `${tag}-agent@example.com`,
        emailLower: `${tag}-agent@example.com`,
        passwordHash: 'x',
        role: Role.AGENT,
      },
    });
    agentId = agent.id;
    accountIds.push(agent.id);
  });

  afterAll(async () => {
    if (dbAvailable) {
      await prisma.listing.deleteMany({ where: { agentId } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    }
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('exposes system info: version, retention, SLA, out-of-scope, value-score (Req 1.6, 14.10, 19.10, 20.5, 12.8)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/system/info');
    expect(res.status).toBe(200);
    expect(res.body.apiVersion).toBe('v1'); // Req 1.6
    expect(res.body.retention).toMatchObject({
      searchLogDays: 180,
      chatMessageDays: 365,
      operationalLogDays: 30,
    }); // Req 14.10
    expect(res.body.sla.hasSla).toBe(false); // Req 19.10
    expect(res.body.outOfScope).toEqual(
      expect.arrayContaining([
        'AI recommendation',
        'LLM natural-language parsing',
        'chatbot',
        'generative content',
        'predictive pricing',
      ]),
    ); // Req 20.5
    expect(res.body.valueScore.formulaVersion).toBe('vs-1.0.0'); // Req 12.8
    expect(res.body.valueScore.weights).toEqual({
      priceValue: 40,
      transit: 30,
      amenities: 20,
      completeness: 10,
    });
  });

  it('rejects out-of-scope NL search and AI recommendations with OUT_OF_SCOPE (Req 20.3, 20.4)', async () => {
    if (!dbAvailable) return;
    const nl = await http().post('/system/nl-search').send({});
    expect(nl.status).toBe(400);
    expect(nl.body.code).toBe('OUT_OF_SCOPE');

    const rec = await http().post('/system/recommendations').send({});
    expect(rec.status).toBe(400);
    expect(rec.body.code).toBe('OUT_OF_SCOPE');
  });

  it('health endpoint reports ready when the database is reachable (Req 19.2, 19.3)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.checks.database).toBe('up');
    // No connection string leaked (Req 19.4).
    expect(JSON.stringify(res.body)).not.toContain('postgresql://');
  });
});
