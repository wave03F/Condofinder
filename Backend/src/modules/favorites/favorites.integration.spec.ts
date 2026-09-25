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
 * Favorites integration tests (Req 11) against the full AppModule and real DB.
 * Skipped when the database is unreachable.
 */
describe('Favorites (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let agentId: string;
  const accountIds: string[] = [];
  const tag = `fav-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
      await prisma.favorite.deleteMany({ where: { userId: { in: accountIds } } });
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

  async function seedApproved(title: string): Promise<string> {
    const l = await prisma.listing.create({
      data: {
        agentId,
        projectName: title,
        title,
        description: 'd',
        propertyType: 'condo',
        price: 3_000_000,
        areaSqm: 40,
        pricePerSqm: 75000,
        bedrooms: 1,
        bathrooms: 1,
        address: '1 Rd',
        district: 'Watthana',
        subdistrict: 'x',
        latitude: 13.74,
        longitude: 100.55,
        status: ListingStatus.APPROVED,
      },
    });
    return l.id;
  }

  it('adds an approved listing to favorites, idempotently (Req 11.1, 11.2)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const listingId = await seedApproved(`${tag}-l1`);

    const first = await http()
      .post('/favorites')
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId });
    expect(first.status).toBe(200);
    expect(first.body.created).toBe(true);

    const second = await http()
      .post('/favorites')
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId });
    expect(second.status).toBe(200);
    expect(second.body.created).toBe(false); // idempotent (Req 11.2)
    expect(second.body.favoriteId).toBe(first.body.favoriteId);
  });

  it('returns 404 when favoriting a non-existent listing (Req 11.6)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const res = await http()
      .post('/favorites')
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId: 'does-not-exist' });
    expect(res.status).toBe(404);
  });

  it('lists favorites with cursor pagination (Req 11.4)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const ids = await Promise.all([
      seedApproved(`${tag}-p1`),
      seedApproved(`${tag}-p2`),
      seedApproved(`${tag}-p3`),
    ]);
    for (const id of ids) {
      await http()
        .post('/favorites')
        .set('Authorization', `Bearer ${token}`)
        .send({ listingId: id });
    }

    const page1 = await http()
      .get('/favorites')
      .set('Authorization', `Bearer ${token}`)
      .query({ pageSize: 2 });
    expect(page1.status).toBe(200);
    expect(page1.body.pageSize).toBe(2);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.total).toBe(3);
    expect(page1.body.nextCursor).toEqual(expect.any(String));

    const page2 = await http()
      .get('/favorites')
      .set('Authorization', `Bearer ${token}`)
      .query({ pageSize: 2, cursor: page1.body.nextCursor });
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.nextCursor).toBeNull();
  });

  it('shows an unavailable marker when a favorited listing leaves approved (Req 11.5)', async () => {
    if (!dbAvailable) return;
    const token = await userToken();
    const listingId = await seedApproved(`${tag}-avail`);
    await http().post('/favorites').set('Authorization', `Bearer ${token}`).send({ listingId });

    // Listing leaves approved (e.g. archived).
    await prisma.listing.update({
      where: { id: listingId },
      data: { status: ListingStatus.ARCHIVED },
    });

    const list = await http().get('/favorites').set('Authorization', `Bearer ${token}`);
    const entry = list.body.items.find(
      (i: { listingId?: string; listing?: { id: string } }) =>
        i.listingId === listingId || i.listing?.id === listingId,
    );
    expect(entry).toBeDefined();
    expect(entry.available).toBe(false); // Req 11.5
    expect(entry.listing).toBeUndefined(); // no unpublished detail exposed
  });

  it("removes only the requesting user's favorite (Req 11.3)", async () => {
    if (!dbAvailable) return;
    const userA = await userToken();
    const userB = await userToken();
    const listingId = await seedApproved(`${tag}-shared`);
    await http().post('/favorites').set('Authorization', `Bearer ${userA}`).send({ listingId });
    await http().post('/favorites').set('Authorization', `Bearer ${userB}`).send({ listingId });

    // User A deletes their favorite.
    const del = await http()
      .delete(`/favorites/${listingId}`)
      .set('Authorization', `Bearer ${userA}`);
    expect(del.status).toBe(204);

    // User B's favorite remains.
    const bList = await http().get('/favorites').set('Authorization', `Bearer ${userB}`);
    const bHas = bList.body.items.some(
      (i: { listingId?: string; listing?: { id: string } }) =>
        i.listingId === listingId || i.listing?.id === listingId,
    );
    expect(bHas).toBe(true);

    // A second delete by A now 404 (already gone).
    const del2 = await http()
      .delete(`/favorites/${listingId}`)
      .set('Authorization', `Bearer ${userA}`);
    expect(del2.status).toBe(404);
  });
});
