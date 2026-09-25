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
 * Search integration tests (Req 7, 14) against the full AppModule and real DB.
 * Listings are inserted directly as APPROVED for deterministic assertions; the
 * lifecycle path is covered by the listings suite. Skipped if DB unreachable.
 */
describe('Search (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let agentId: string;
  const tag = `srch-${Date.now()}-${Math.random().toString(36).slice(2)}`;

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

    await seedListing({
      title: `${tag} Riverside`,
      price: 2_000_000,
      area: 40,
      bedrooms: 1,
      amenities: ['pool'],
    });
    await seedListing({
      title: `${tag} Downtown`,
      price: 5_000_000,
      area: 50,
      bedrooms: 2,
      amenities: ['pool', 'fitness'],
    });
    await seedListing({
      title: `${tag} Suburb`,
      price: 3_000_000,
      area: 60,
      bedrooms: 3,
      amenities: ['fitness'],
    });
    // A non-approved listing that must never appear (Req 7.11).
    await seedListing({
      title: `${tag} Hidden`,
      price: 2_500_000,
      area: 45,
      bedrooms: 1,
      amenities: [],
      status: ListingStatus.DRAFT,
    });
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  async function seedListing(opts: {
    title: string;
    price: number;
    area: number;
    bedrooms: number;
    amenities: string[];
    status?: ListingStatus;
  }): Promise<void> {
    const amenities = await prisma.amenity.findMany({ where: { code: { in: opts.amenities } } });
    await prisma.listing.create({
      data: {
        agentId,
        projectName: opts.title,
        title: opts.title,
        description: 'searchable description',
        propertyType: 'condo',
        price: opts.price,
        areaSqm: opts.area,
        pricePerSqm: opts.price / opts.area,
        bedrooms: opts.bedrooms,
        bathrooms: 1,
        address: '1 Rd',
        district: 'Watthana',
        subdistrict: 'Khlong Toei Nuea',
        latitude: 13.73,
        longitude: 100.56,
        status: opts.status ?? ListingStatus.APPROVED,
        amenities: { create: amenities.map((a) => ({ amenityId: a.id })) },
      },
    });
  }

  const http = () => request(app.getHttpServer());

  it('returns only approved listings matching a case-insensitive text query (Req 7.1, 7.11)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/search/listings').query({ q: tag.toUpperCase() });
    expect(res.status).toBe(200);
    // 3 approved listings share the tag; the DRAFT one must be excluded.
    expect(res.body.total).toBe(3);
    expect(res.body.items.every((i: { status: string }) => i.status === 'APPROVED')).toBe(true);
    expect(res.body.items.some((i: { title: string }) => i.title.includes('Hidden'))).toBe(false);
  });

  it('applies price range and returns 422 when priceMin > priceMax (Req 7.3, 7.6)', async () => {
    if (!dbAvailable) return;
    const ok = await http()
      .get('/search/listings')
      .query({ q: tag, priceMin: 2_500_000, priceMax: 4_000_000 });
    expect(ok.status).toBe(200);
    expect(ok.body.total).toBe(1); // only the 3M Suburb

    const bad = await http()
      .get('/search/listings')
      .query({ q: tag, priceMin: 5000, priceMax: 1000 });
    expect(bad.status).toBe(422);
    expect(bad.body.fieldErrors.priceMin).toBeDefined();
  });

  it('supports amenity ALL vs ANY modes (Req 7.4)', async () => {
    if (!dbAvailable) return;
    const all = await http()
      .get('/search/listings')
      .query({ q: tag, amenities: 'pool,fitness', amenityMode: 'all' });
    expect(all.body.total).toBe(1); // only Downtown has both

    const any = await http()
      .get('/search/listings')
      .query({ q: tag, amenities: 'pool,fitness', amenityMode: 'any' });
    expect(any.body.total).toBe(3); // all three have at least one
  });

  it('sorts by price ascending and descending (Req 7.8)', async () => {
    if (!dbAvailable) return;
    const asc = await http().get('/search/listings').query({ q: tag, sort: 'price_asc' });
    const prices = asc.body.items.map((i: { price: number }) => i.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    const desc = await http().get('/search/listings').query({ q: tag, sort: 'price_desc' });
    const dprices = desc.body.items.map((i: { price: number }) => i.price);
    expect(dprices).toEqual([...dprices].sort((a, b) => b - a));
  });

  it('paginates with a cursor and returns response envelope (Req 7.9, 7.10)', async () => {
    if (!dbAvailable) return;
    const page1 = await http()
      .get('/search/listings')
      .query({ q: tag, pageSize: 2, sort: 'price_asc' });
    expect(page1.status).toBe(200);
    expect(page1.body).toMatchObject({
      pageSize: 2,
      total: 3,
      totalKind: 'exact',
    });
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.nextCursor).toEqual(expect.any(String));

    const page2 = await http()
      .get('/search/listings')
      .query({ q: tag, pageSize: 2, sort: 'price_asc', cursor: page1.body.nextCursor });
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.nextCursor).toBeNull();

    // No overlap between pages.
    const ids1 = page1.body.items.map((i: { id: string }) => i.id);
    const ids2 = page2.body.items.map((i: { id: string }) => i.id);
    expect(ids1.filter((id: string) => ids2.includes(id))).toHaveLength(0);
  });

  it('writes a redacted Search_Log entry without secrets (Req 14.1-14.3)', async () => {
    if (!dbAvailable) return;
    const before = await prisma.searchLog.count();
    await http()
      .get('/search/listings')
      .query({ q: `${tag} logging`, priceMin: 1000 });
    const after = await prisma.searchLog.count();
    expect(after).toBeGreaterThan(before);

    const latest = await prisma.searchLog.findFirst({ orderBy: { createdAt: 'desc' } });
    expect(latest?.searchType).toBe('listing_search');
    expect((latest?.query ?? '').length).toBeLessThanOrEqual(200);
    const serialized = JSON.stringify(latest);
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('accessToken');
  });

  it('rejects a text query longer than 200 chars with 422 (Req 7.2)', async () => {
    if (!dbAvailable) return;
    const longQ = 'a'.repeat(201);
    const res = await http().get('/search/listings').query({ q: longQ });
    expect(res.status).toBe(422);
  });
});
