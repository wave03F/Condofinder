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
 * Listing lifecycle + moderation integration tests (Req 6, 18) against the full
 * AppModule and real database. Skipped when the database is unreachable.
 */
describe('Listings lifecycle (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;

  const password = 'a-strong-password-123';
  const uniq = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const validListing = () => ({
    projectName: 'Sky Condo',
    title: 'Cozy 1BR near BTS',
    description: 'A nice unit',
    propertyType: 'condo',
    price: 3500000,
    areaSqm: 32.5,
    bedrooms: 1,
    bathrooms: 1,
    floor: 12,
    address: '123 Sukhumvit Rd',
    district: 'Watthana',
    subdistrict: 'Khlong Toei Nuea',
    latitude: 13.7373,
    longitude: 100.5601,
    amenityCodes: ['pool', 'fitness'],
  });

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
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Registers an account, promotes its role in the DB, and returns a token. */
  async function actor(role: Role): Promise<{ id: string; token: string }> {
    const email = `listing-${role}-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const account = await prisma.account.update({
      where: { emailLower: email.toLowerCase() },
      data: { role },
    });
    const login = await http().post('/auth/login').send({ email, password });
    return { id: account.id, token: login.body.accessToken };
  }

  async function addBoundImage(listingId: string): Promise<void> {
    await prisma.listingImage.create({
      data: {
        listingId,
        objectKey: `k-${uniq()}`,
        contentType: 'image/jpeg',
        sizeBytes: 1000,
        status: 'BOUND',
        isPrimary: true,
        boundAt: new Date(),
      },
    });
  }

  it('rejects listing creation by a non-agent with 403 (Req 5.4, 5.5)', async () => {
    if (!dbAvailable) return;
    const email = `user-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const login = await http().post('/auth/login').send({ email, password });
    const res = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send(validListing());
    expect(res.status).toBe(403);
  });

  it('creates a DRAFT owned by the agent (Req 6.1)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const res = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(validListing());
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('DRAFT');
    expect(res.body.agentId).toBe(agent.id);
  });

  it('validates price/area/room ranges with 422 (Req 6.3-6.5)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const bad = { ...validListing(), price: -1, areaSqm: 0, bedrooms: 999 };
    const res = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(bad);
    expect(res.status).toBe(422);
  });

  it('rejects invalid WGS84 coordinates with 422 (Req 18.6)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const bad = { ...validListing(), latitude: 999, longitude: 500 };
    const res = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(bad);
    expect(res.status).toBe(422);
  });

  it('rejects submit-for-review without images with 422 (Req 6.7)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const created = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(validListing());
    const res = await http()
      .post(`/listings/${created.body.id}/submit`)
      .set('Authorization', `Bearer ${agent.token}`);
    expect(res.status).toBe(422);
    expect(res.body.fieldErrors.images).toBeDefined();
  });

  it('runs the full lifecycle: submit -> approve -> visible -> edit -> pending -> hidden (Req 6.6, 6.8, 6.10, 6.12)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const admin = await actor(Role.ADMIN);

    const created = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(validListing());
    const id = created.body.id as string;

    await addBoundImage(id);

    // Submit -> PENDING_REVIEW (Req 6.6).
    const submit = await http()
      .post(`/listings/${id}/submit`)
      .set('Authorization', `Bearer ${agent.token}`);
    expect(submit.status).toBe(200);
    expect(submit.body.status).toBe('PENDING_REVIEW');

    // Not visible publicly while pending (Req 6.12).
    expect((await http().get(`/listings/${id}`)).status).toBe(404);

    // Admin approves (Req 6.8).
    const approve = await http()
      .post(`/listings/${id}/approve`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(approve.status).toBe(200);
    expect(approve.body.status).toBe('APPROVED');

    // Now visible publicly (Req 6.12).
    const pub = await http().get(`/listings/${id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.status).toBe('APPROVED');
    expect(pub.body.rejectionReason).toBeUndefined();

    // Operational log recorded for approval (Req 15.7).
    const logs = await prisma.operationalLog.findMany({
      where: { targetId: id, action: 'LISTING_APPROVE' },
    });
    expect(logs.length).toBeGreaterThanOrEqual(1);

    // Editing a published field sends it back to PENDING_REVIEW (Req 6.10).
    const edit = await http()
      .patch(`/listings/${id}`)
      .set('Authorization', `Bearer ${agent.token}`)
      .send({ price: 3600000 });
    expect(edit.status).toBe(200);
    expect(edit.body.status).toBe('PENDING_REVIEW');

    // Hidden again publicly (Req 6.12).
    expect((await http().get(`/listings/${id}`)).status).toBe(404);
  });

  it('admin rejects a pending listing with a reason (Req 6.9)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const admin = await actor(Role.ADMIN);
    const created = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(validListing());
    const id = created.body.id as string;
    await addBoundImage(id);
    await http().post(`/listings/${id}/submit`).set('Authorization', `Bearer ${agent.token}`);

    const reject = await http()
      .post(`/listings/${id}/reject`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Photos do not match description' });
    expect(reject.status).toBe(200);
    expect(reject.body.status).toBe('REJECTED');
    expect(reject.body.rejectionReason).toBe('Photos do not match description');
  });

  it("prevents an agent from editing another agent's listing (404) (Req 5.3)", async () => {
    if (!dbAvailable) return;
    const owner = await actor(Role.AGENT);
    const other = await actor(Role.AGENT);
    const created = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${owner.token}`)
      .send(validListing());
    const res = await http()
      .patch(`/listings/${created.body.id}`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ title: 'hijack' });
    expect(res.status).toBe(404);
  });

  it('archives a listing (Req 6.11)', async () => {
    if (!dbAvailable) return;
    const agent = await actor(Role.AGENT);
    const created = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${agent.token}`)
      .send(validListing());
    const res = await http()
      .post(`/listings/${created.body.id}/archive`)
      .set('Authorization', `Bearer ${agent.token}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ARCHIVED');
  });
});
