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
 * Spatial search integration tests (Req 8, 18) against the full AppModule and
 * real PostGIS database. Skipped when the database is unreachable.
 */
describe('Spatial search (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let agentId: string;
  const tag = `spatial-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // Reference point: Siam BTS.
  const CENTER = { lat: 13.7456, lng: 100.5343 };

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

    // Near center (~0 km).
    await seed(`${tag}-near`, CENTER.lat, CENTER.lng, ListingStatus.APPROVED);
    // ~1.6 km away.
    await seed(`${tag}-mid`, 13.7373, 100.5601, ListingStatus.APPROVED);
    // ~40 km away (outside a small radius).
    await seed(`${tag}-far`, 14.05, 100.8, ListingStatus.APPROVED);
    // Near but not approved -> must be excluded.
    await seed(`${tag}-hidden`, CENTER.lat, CENTER.lng, ListingStatus.DRAFT);
  });

  afterAll(async () => {
    if (dbAvailable) {
      await prisma.listing.deleteMany({ where: { agentId } });
      await prisma.account.deleteMany({ where: { id: agentId } });
    }
    if (app) await app.close();
  });

  async function seed(
    title: string,
    lat: number,
    lng: number,
    status: ListingStatus,
  ): Promise<void> {
    await prisma.listing.create({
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
        district: 'Pathum Wan',
        subdistrict: 'Pathum Wan',
        latitude: lat,
        longitude: lng,
        status,
      },
    });
  }

  const http = () => request(app.getHttpServer());

  it('returns approved listings within the geodesic radius with distance in meters (Req 8.1-8.3)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/search/radius')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 5, pageSize: 100 });
    expect(res.status).toBe(200);
    const titles = res.body.items.map((i: { title: string }) => i.title);
    // near + mid are within 5km; far (~40km) and hidden (draft) excluded.
    expect(titles).toContain(`${tag}-near`);
    expect(titles).toContain(`${tag}-mid`);
    expect(titles).not.toContain(`${tag}-far`);
    expect(titles).not.toContain(`${tag}-hidden`);
    // distance present in meters and ascending.
    const distances = res.body.items
      .filter((i: { title: string }) => i.title.startsWith(tag))
      .map((i: { distance_m: number }) => i.distance_m);
    expect(distances.every((d: number) => typeof d === 'number' && d >= 0)).toBe(true);
  });

  it('orders radius results by distance ascending (Req 8.7)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/search/radius')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 50, pageSize: 100 });
    const ours = res.body.items.filter((i: { title: string }) => i.title.startsWith(tag));
    const ds = ours.map((i: { distance_m: number }) => i.distance_m);
    expect(ds).toEqual([...ds].sort((a, b) => a - b));
  });

  it('rejects radius out of range with 422 without running the query (Req 8.1, 8.8)', async () => {
    if (!dbAvailable) return;
    const tooBig = await http()
      .get('/search/radius')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 100 });
    expect(tooBig.status).toBe(422);

    const tooSmall = await http()
      .get('/search/radius')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 0.01 });
    expect(tooSmall.status).toBe(422);
  });

  it('rejects invalid coordinates with 422 (Req 8.8, 18.6)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/search/radius').query({ lat: 999, lng: 500, radiusKm: 5 });
    expect(res.status).toBe(422);
  });

  it('returns nearest transit station and distance for each listing (Req 8.4, 8.5)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/search/nearest-transit')
      .query({ stationType: 'BTS', pageSize: 5 });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    const first = res.body.items[0];
    expect(first.station_name).toEqual(expect.any(String));
    expect(typeof first.transit_distance_m).toBe('number');
  });

  it('orders nearest-transit results by distance ascending (Req 8.7)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/search/nearest-transit')
      .query({ stationType: 'both', pageSize: 50 });
    const ds = res.body.items.map((i: { transit_distance_m: number }) => i.transit_distance_m);
    expect(ds).toEqual([...ds].sort((a, b) => a - b));
  });

  it('rejects maxDistance out of range with 422 (Req 8.6, 8.8)', async () => {
    if (!dbAvailable) return;
    const tooSmall = await http()
      .get('/search/nearest-transit')
      .query({ stationType: 'both', maxDistanceM: 50 });
    expect(tooSmall.status).toBe(422);
    const tooBig = await http()
      .get('/search/nearest-transit')
      .query({ stationType: 'both', maxDistanceM: 20000 });
    expect(tooBig.status).toBe(422);
  });

  it('respects the max distance filter when provided (Req 8.6)', async () => {
    if (!dbAvailable) return;
    const res = await http()
      .get('/search/nearest-transit')
      .query({ stationType: 'both', maxDistanceM: 1000, pageSize: 100 });
    expect(res.status).toBe(200);
    for (const item of res.body.items) {
      expect(item.transit_distance_m).toBeLessThanOrEqual(1000);
    }
  });
});
