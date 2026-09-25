import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ListingStatus, Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Comparison + Value_Score integration tests (Req 12) against the full AppModule
 * and real PostGIS. Skipped when the database is unreachable.
 */
describe('Comparison (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let agentId: string;
  const accountIds: string[] = [];
  const tag = `cmp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
      const lists = await prisma.comparisonList.findMany({ where: { userId: { in: accountIds } } });
      await prisma.comparisonMember.deleteMany({
        where: { comparisonListId: { in: lists.map((l) => l.id) } },
      });
      await prisma.comparisonList.deleteMany({ where: { userId: { in: accountIds } } });
      await prisma.listing.deleteMany({ where: { agentId } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    }
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function userToken(): Promise<string> {
    const email = `${tag}-u-${Math.random().toString(36).slice(2)}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const acc = await prisma.account.findUnique({ where: { emailLower: email.toLowerCase() } });
    accountIds.push(acc!.id);
    return (await http().post('/auth/login').send({ email, password })).body.accessToken;
  }

  async function seedApproved(title: string, amenityCodes: string[] = []): Promise<string> {
    const amenities = await prisma.amenity.findMany({ where: { code: { in: amenityCodes } } });
    const l = await prisma.listing.create({
      data: {
        agentId,
        projectName: title,
        title,
        description: 'd',
        propertyType: 'condo',
        price: 2_000_000,
        areaSqm: 40,
        pricePerSqm: 50000,
        bedrooms: 1,
        bathrooms: 1,
        address: '1 Rd',
        district: 'Watthana',
        subdistrict: 'x',
        latitude: 13.7456,
        longitude: 100.5343,
        status: ListingStatus.APPROVED,
        amenities: { create: amenities.map((a) => ({ amenityId: a.id })) },
      },
    });
    return l.id;
  }

  it('creates a comparison list with a 1..100 char name (Req 12.1)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const res = await http()
      .post('/comparisons')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'My shortlist' });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('My shortlist');

    const bad = await http()
      .post('/comparisons')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '' });
    expect(bad.status).toBe(422);
  });

  it('enforces max 10 lists per user (Req 12.2)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    for (let i = 0; i < 10; i++) {
      const r = await http()
        .post('/comparisons')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: `L${i}` });
      expect(r.status).toBe(201);
    }
    const over = await http()
      .post('/comparisons')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'L11' });
    expect(over.status).toBe(422);
  });

  it('adds members idempotently and enforces max 4 (Req 12.3, 12.4)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const listId = (
      await http()
        .post('/comparisons')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'cmp' })
    ).body.id;
    const ids = await Promise.all([1, 2, 3, 4, 5].map((n) => seedApproved(`${tag}-m${n}`)));

    for (let i = 0; i < 4; i++) {
      const r = await http()
        .post(`/comparisons/${listId}/members`)
        .set('Authorization', `Bearer ${token}`)
        .send({ listingId: ids[i] });
      expect(r.status).toBe(200);
      expect(r.body.added).toBe(true);
    }
    // Idempotent re-add of an existing member.
    const dup = await http()
      .post(`/comparisons/${listId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId: ids[0] });
    expect(dup.status).toBe(200);
    expect(dup.body.added).toBe(false); // Req 12.4

    // 5th distinct member exceeds the cap.
    const over = await http()
      .post(`/comparisons/${listId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId: ids[4] });
    expect(over.status).toBe(422); // Req 12.3
  });

  it('reads a comparison with metrics, Value_Score, subScores, weights, version, inputs (Req 12.5, 12.8)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const listId = (
      await http()
        .post('/comparisons')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'read' })
    ).body.id;
    const listingId = await seedApproved(`${tag}-read`, ['pool', 'fitness']);
    await http()
      .post(`/comparisons/${listId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId });

    const res = await http().get(`/comparisons/${listId}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.members).toHaveLength(1);
    const m = res.body.members[0];
    expect(m).toMatchObject({
      available: true,
      price: 2_000_000,
      pricePerSqm: 50000,
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 40,
    });
    expect(m.amenityCodes.sort()).toEqual(['fitness', 'pool']);
    expect(typeof m.transitDistanceM).toBe('number');
    expect(m.valueScore.score).toBeGreaterThanOrEqual(0);
    expect(m.valueScore.score).toBeLessThanOrEqual(100);
    expect(m.valueScore.formulaVersion).toBe('vs-1.0.0');
    expect(m.valueScore.weights).toEqual({
      priceValue: 40,
      transit: 30,
      amenities: 20,
      completeness: 10,
    });
    expect(m.valueScore.subScores).toBeDefined();
    expect(m.valueScore.inputs).toBeDefined();
  });

  it('recomputes Value_Score on read after listing data changes (Req 12.11)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const listId = (
      await http()
        .post('/comparisons')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'recompute' })
    ).body.id;
    const listingId = await seedApproved(`${tag}-rc`);
    await http()
      .post(`/comparisons/${listId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId });

    const before = (
      await http().get(`/comparisons/${listId}`).set('Authorization', `Bearer ${token}`)
    ).body.members[0].valueScore.score;

    // Add amenities -> amenity sub-score increases -> total changes on next read.
    const amenities = await prisma.amenity.findMany({
      where: { code: { in: ['pool', 'fitness', 'parking', 'cctv'] } },
    });
    await prisma.listingAmenity.createMany({
      data: amenities.map((a) => ({ listingId, amenityId: a.id })),
      skipDuplicates: true,
    });

    const after = (
      await http().get(`/comparisons/${listId}`).set('Authorization', `Bearer ${token}`)
    ).body.members[0].valueScore.score;
    expect(after).toBeGreaterThan(before); // recomputed (Req 12.11)
  });

  it("does not allow reading another user's comparison list (404) (Req 5.2)", async () => {
    if (!dbAvailable) return;
    const owner = await userToken();
    const other = await userToken();
    const listId = (
      await http()
        .post('/comparisons')
        .set('Authorization', `Bearer ${owner}`)
        .send({ name: 'private' })
    ).body.id;
    const res = await http().get(`/comparisons/${listId}`).set('Authorization', `Bearer ${other}`);
    expect(res.status).toBe(404);
  });
});
