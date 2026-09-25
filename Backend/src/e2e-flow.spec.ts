import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor';
import { PrismaService } from './common/prisma/prisma.service';

/**
 * End-to-end cross-module flow (Req 20 integration): a listing goes from agent
 * creation through moderation to public discovery, favoriting, comparison with a
 * Value_Score, and a chat conversation. Verifies modules interoperate correctly
 * on a single shared database. Skipped when the database is unreachable.
 */
describe('E2E cross-module flow', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  const accountIds: string[] = [];
  const tag = `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
      const convs = await prisma.conversation.findMany({
        where: { OR: [{ userId: { in: accountIds } }, { agentId: { in: accountIds } }] },
      });
      const convIds = convs.map((c) => c.id);
      await prisma.chatMessage.deleteMany({ where: { conversationId: { in: convIds } } });
      await prisma.chatRead.deleteMany({ where: { conversationId: { in: convIds } } });
      await prisma.conversation.deleteMany({ where: { id: { in: convIds } } });
      const lists = await prisma.comparisonList.findMany({ where: { userId: { in: accountIds } } });
      await prisma.comparisonMember.deleteMany({
        where: { comparisonListId: { in: lists.map((l) => l.id) } },
      });
      await prisma.comparisonList.deleteMany({ where: { userId: { in: accountIds } } });
      await prisma.favorite.deleteMany({ where: { userId: { in: accountIds } } });
      await prisma.listingImage.deleteMany({ where: { objectKey: { startsWith: `${tag}-` } } });
      await prisma.listing.deleteMany({ where: { agentId: { in: accountIds } } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    }
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function makeAccount(role: Role): Promise<{ id: string; token: string }> {
    const email = `${tag}-${role}-${Math.random().toString(36).slice(2)}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const acc = await prisma.account.update({
      where: { emailLower: email.toLowerCase() },
      data: { role },
    });
    accountIds.push(acc.id);
    const token = (await http().post('/auth/login').send({ email, password })).body.accessToken;
    return { id: acc.id, token };
  }

  it('runs the full lifecycle across all modules', async () => {
    if (!dbAvailable) return;

    const agent = await makeAccount(Role.AGENT);
    const admin = await makeAccount(Role.ADMIN);
    const user = await makeAccount(Role.USER);

    const uniqueType = `${tag}-type`;
    const created = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send({
        projectName: `${tag} Tower`,
        title: `${tag} Riverside 1BR`,
        description: 'Bright unit near the river',
        propertyType: uniqueType,
        price: 4_200_000,
        areaSqm: 42,
        bedrooms: 1,
        bathrooms: 1,
        address: '99 River Rd',
        district: 'Khlong San',
        subdistrict: 'Khlong Ton Sai',
        latitude: 13.7295,
        longitude: 100.51,
        amenityCodes: ['pool', 'fitness'],
      });
    expect(created.status).toBe(201); // Req 6.1
    const listingId = created.body.id as string;

    await prisma.listingImage.create({
      data: {
        listingId,
        objectKey: `${tag}-img`,
        contentType: 'image/jpeg',
        sizeBytes: 2048,
        status: 'BOUND',
        isPrimary: true,
        boundAt: new Date(),
      },
    });

    const submit = await http()
      .post(`/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${agent.token}`);
    expect(submit.status).toBe(200);
    expect(submit.body.status).toBe('PENDING_REVIEW'); // Req 6.6

    expect((await http().get(`/listings/${listingId}`)).status).toBe(404); // Req 6.12

    const approve = await http()
      .post(`/listings/${listingId}/approve`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(approve.status).toBe(200); // Req 6.8

    const search = await http()
      .get('/search/listings')
      .set('Authorization', `Bearer ${user.token}`)
      .query({ propertyType: uniqueType });
    expect(search.status).toBe(200);
    expect(search.body.total).toBe(1); // Req 7
    expect(search.body.items[0].id).toBe(listingId);

    const radius = await http()
      .get('/search/radius')
      .query({ lat: 13.7295, lng: 100.51, radiusKm: 5, pageSize: 100 });
    expect(radius.status).toBe(200);
    expect(radius.body.items.some((i: { id: string }) => i.id === listingId)).toBe(true); // Req 8

    const fav = await http()
      .post('/favorites')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ listingId });
    expect(fav.status).toBe(200);
    expect(fav.body.created).toBe(true); // Req 11

    const cmp = await http()
      .post('/comparisons')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ name: 'My shortlist' });
    expect(cmp.status).toBe(201);
    await http()
      .post(`/comparisons/${cmp.body.id}/members`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ listingId });
    const cmpRead = await http()
      .get(`/comparisons/${cmp.body.id}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(cmpRead.status).toBe(200);
    expect(cmpRead.body.members[0].valueScore.formulaVersion).toBe('vs-1.0.0'); // Req 12
    expect(cmpRead.body.members[0].valueScore.score).toBeGreaterThan(0);

    const conv = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ listingId });
    expect(conv.status).toBe(201);
    expect(conv.body.agentId).toBe(agent.id); // Req 13.3
    const msg = await http()
      .post(`/conversations/${conv.body.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ body: 'Is this unit still available?' });
    expect(msg.status).toBe(201);

    const history = await http()
      .get(`/conversations/${conv.body.id}/messages`)
      .set('Authorization', `Bearer ${agent.token}`);
    expect(history.status).toBe(200);
    expect(
      history.body.items.some((m: { body: string }) => m.body.includes('still available')),
    ).toBe(true); // Req 13.9
  });

  it('confirms canonical error status codes across the surface (Req 16.4)', async () => {
    if (!dbAvailable) return;
    const user = await makeAccount(Role.USER);

    expect((await http().get('/users/me')).status).toBe(401); // Req 5.6

    const forbidden = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${user.token}`)
      .send({});
    expect(forbidden.status).toBe(403); // Req 5.5

    expect((await http().get('/listings/nope-xyz')).status).toBe(404); // Req 6.12, 16.5

    const invalid = await http().post('/auth/register').send({ email: 'x', password: 'short' });
    expect(invalid.status).toBe(422);
    expect(invalid.body).toMatchObject({
      code: expect.any(String),
      message: expect.any(String),
      fieldErrors: expect.any(Object),
      requestId: expect.any(String),
      timestamp: expect.any(String),
    }); // Req 16.4

    const oos = await http().post('/system/nl-search').send({});
    expect(oos.status).toBe(400);
    expect(oos.body.code).toBe('OUT_OF_SCOPE'); // Req 20.3
  });
});
