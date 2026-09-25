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
 * Map data integration tests (Req 9) against the full AppModule and real PostGIS.
 * Skipped when the database is unreachable.
 */
describe('Map data (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let agentId: string;
  const tag = `map-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // A tight bounding box around a base point (Bangkok).
  const BOX = { minLat: 13.7, minLng: 100.5, maxLat: 13.8, maxLng: 100.6 };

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
  });

  afterAll(async () => {
    if (dbAvailable) {
      await prisma.listing.deleteMany({ where: { agentId } });
      await prisma.account.deleteMany({ where: { id: agentId } });
    }
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('returns pins with detail when few listings match, only approved (Req 9.1, 9.4)', async () => {
    if (!dbAvailable) return;
    // Seed 3 approved inside the box + 1 draft (excluded) + 1 approved outside box.
    // Scope by a unique propertyType so the assertion is isolated from other data.
    const pt = `${tag}-pins-type`;
    await prisma.listing.createMany({
      data: [
        pin(`${tag}-a`, 13.74, 100.54, ListingStatus.APPROVED, pt),
        pin(`${tag}-b`, 13.75, 100.55, ListingStatus.APPROVED, pt),
        pin(`${tag}-c`, 13.76, 100.56, ListingStatus.APPROVED, pt),
        pin(`${tag}-draft`, 13.74, 100.54, ListingStatus.DRAFT, pt),
        pin(`${tag}-out`, 13.9, 100.7, ListingStatus.APPROVED, pt),
      ],
    });

    const res = await http()
      .get('/map')
      .query({ ...BOX, propertyType: pt });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('pins');
    const titles = res.body.items
      .map((i: { title: string }) => i.title)
      .filter((t: string) => t?.startsWith(tag));
    expect(titles).toContain(`${tag}-a`);
    expect(titles).not.toContain(`${tag}-draft`);
    expect(titles).not.toContain(`${tag}-out`);
    // Pin detail fields present (Req 9.4).
    const sample = res.body.items.find((i: { title: string }) => i.title === `${tag}-a`);
    expect(sample).toMatchObject({
      type: 'pin',
      latitude: expect.any(Number),
      longitude: expect.any(Number),
      price: expect.any(Number),
      propertyType: expect.any(String),
    });
  });

  it('rejects bounds with min >= max with 422 (Req 9.5)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/map')
      .query({ minLat: 13.8, minLng: 100.5, maxLat: 13.7, maxLng: 100.6 });
    expect(res.status).toBe(422);
    expect(res.body.fieldErrors.minLat).toBeDefined();
  });

  it('rejects out-of-range WGS84 bounds with 422 (Req 9.5)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/map')
      .query({ minLat: -100, minLng: 100.5, maxLat: 13.8, maxLng: 100.6 });
    expect(res.status).toBe(422);
  });

  it('applies structured filters like search (Req 9.6)', async () => {
    if (!dbAvailable) return;
    // Filter by a distinctive property type only these have.
    await prisma.listing.create({
      data: {
        ...pin(`${tag}-villa`, 13.745, 100.545, ListingStatus.APPROVED),
        propertyType: `${tag}-villa-type`,
      },
    });
    const res = await http()
      .get('/map')
      .query({ ...BOX, propertyType: `${tag}-villa-type` });
    expect(res.status).toBe(200);
    const titles = res.body.items.map((i: { title: string }) => i.title);
    expect(titles).toContain(`${tag}-villa`);
    expect(titles).not.toContain(`${tag}-a`);
  });

  it('returns clusters with count + centroid when > 500 listings match, capped at 500 (Req 9.2, 9.3)', async () => {
    if (!dbAvailable) return;
    // Seed 501 approved listings spread across the box to trigger clustering.
    const many = Array.from({ length: 501 }, (_, i) => {
      const lat = BOX.minLat + (i % 25) * 0.003;
      const lng = BOX.minLng + (Math.floor(i / 25) % 25) * 0.003;
      return pin(`${tag}-cl-${i}`, lat, lng, ListingStatus.APPROVED, `${tag}-cluster-type`);
    });
    await prisma.listing.createMany({ data: many });

    const res = await http()
      .get('/map')
      .query({ ...BOX, propertyType: `${tag}-cluster-type` });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('clusters');
    expect(res.body.total).toBe(501);
    expect(res.body.items.length).toBeLessThanOrEqual(500);
    expect(res.body.items.length).toBeGreaterThan(0);
    const cluster = res.body.items[0];
    expect(cluster).toMatchObject({
      type: 'cluster',
      count: expect.any(Number),
      centroidLat: expect.any(Number),
      centroidLng: expect.any(Number),
    });
    // Sum of cluster counts equals total.
    const sum = res.body.items.reduce((acc: number, c: { count: number }) => acc + c.count, 0);
    expect(sum).toBe(501);
  });

  function pin(
    title: string,
    lat: number,
    lng: number,
    status: ListingStatus,
    propertyType = 'condo',
  ) {
    return {
      agentId,
      projectName: title,
      title,
      description: 'd',
      propertyType,
      price: 3_000_000,
      areaSqm: 40,
      pricePerSqm: 75000,
      bedrooms: 1,
      bathrooms: 1,
      address: '1 Rd',
      district: 'Watthana',
      subdistrict: 'x',
      latitude: lat,
      longitude: lng,
      status,
    };
  }
});
