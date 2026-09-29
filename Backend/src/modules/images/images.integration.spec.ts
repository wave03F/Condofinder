import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ListingStatus, Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MAX_FILE_BYTES, READ_URL_TTL_SECONDS, UPLOAD_URL_TTL_SECONDS } from './dto/images.dto';
import { InMemoryStorage } from './storage/in-memory-storage';
import { OBJECT_STORAGE } from './storage/object-storage';

/**
 * Images (R2) integration tests (Req 10) with an in-memory storage stub and the
 * full AppModule. Skipped when the database is unreachable.
 */
describe('Images / R2 (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const storage = new InMemoryStorage();
  let dbAvailable = false;

  const password = 'a-strong-password-123';
  const uniq = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const validListing = () => ({
    projectName: 'Sky Condo',
    title: 'Unit',
    description: 'desc',
    propertyType: 'condo',
    price: 3500000,
    areaSqm: 32.5,
    bedrooms: 1,
    bathrooms: 1,
    address: '123 Rd',
    district: 'Watthana',
    subdistrict: 'Khlong Toei Nuea',
    latitude: 13.7373,
    longitude: 100.5601,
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

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(OBJECT_STORAGE)
      .useValue(storage)
      .compile();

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

  async function agentToken(): Promise<string> {
    const email = `img-agent-${uniq()}@example.com`;
    await http().post('/auth/register').send({ email, password });
    await prisma.account.update({
      where: { emailLower: email.toLowerCase() },
      data: { role: Role.AGENT },
    });
    return (await http().post('/auth/login').send({ email, password })).body.accessToken;
  }

  async function createListing(token: string): Promise<string> {
    const res = await http()
      .post('/listings')
      .set('Authorization', `Bearer ${token}`)
      .send(validListing());
    return res.body.id as string;
  }

  it('presigns an upload URL with <= 10 minute TTL and accepted type (Req 10.1, 10.2)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);

    const res = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
    expect(res.body.uploadUrl).toEqual(expect.any(String));
    expect(res.body.expiresInSeconds).toBeLessThanOrEqual(UPLOAD_URL_TTL_SECONDS);
    expect(res.body.expiresInSeconds).toBe(600);
  });

  it('rejects an unsupported content type with 422 (Req 10.2)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);
    const res = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/gif' });
    expect(res.status).toBe(422);
  });

  it('confirms a valid uploaded object and binds it (Req 10.4)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);

    const presign = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/png' });
    const { imageId, objectKey } = presign.body;

    // Simulate a successful client-side upload of a valid file.
    storage.putObject(objectKey, { contentType: 'image/png', sizeBytes: 2048 });

    const confirm = await http()
      .post(`/listings/${listingId}/images/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({ imageId });
    expect(confirm.status).toBe(200);
    expect(confirm.body.status).toBe('BOUND');

    const stored = await prisma.listingImage.findUnique({ where: { id: imageId } });
    expect(stored?.status).toBe('BOUND');
    expect(stored?.sizeBytes).toBe(2048);
  });

  it('rejects confirm when the stored object is too large with 422 (Req 10.3, 10.5)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);
    const presign = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/jpeg' });
    const { imageId, objectKey } = presign.body;

    storage.putObject(objectKey, { contentType: 'image/jpeg', sizeBytes: MAX_FILE_BYTES + 1 });

    const confirm = await http()
      .post(`/listings/${listingId}/images/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({ imageId });
    expect(confirm.status).toBe(422);
    expect(confirm.body.fieldErrors.size).toBeDefined();
  });

  it('rejects confirm when stored content type is not allowed with 422 (Req 10.5)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);
    const presign = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/jpeg' });
    const { imageId, objectKey } = presign.body;

    // Uploaded object turns out to be a disallowed type.
    storage.putObject(objectKey, { contentType: 'application/pdf', sizeBytes: 1000 });

    const confirm = await http()
      .post(`/listings/${listingId}/images/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({ imageId });
    expect(confirm.status).toBe(422);
  });

  it('enforces the 10-image cap per listing (Req 10.3)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);

    for (let i = 0; i < 10; i++) {
      const p = await http()
        .post(`/listings/${listingId}/images/presign`)
        .set('Authorization', `Bearer ${token}`)
        .send({ contentType: 'image/jpeg' });
      expect(p.status).toBe(201);
    }
    const over = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/jpeg' });
    expect(over.status).toBe(422);
    expect(over.body.fieldErrors.images).toBeDefined();
  });

  it('returns a presigned read URL with <= 60 minute TTL for a bound image (Req 10.9)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);
    const presign = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/webp' });
    const { imageId, objectKey } = presign.body;
    storage.putObject(objectKey, { contentType: 'image/webp', sizeBytes: 1024 });
    await http()
      .post(`/listings/${listingId}/images/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({ imageId });

    // The owning agent can read images of their own unpublished (DRAFT) listing.
    const read = await http()
      .get(`/listings/${listingId}/images/${imageId}/url`)
      .set('Authorization', `Bearer ${token}`);
    expect(read.status).toBe(200);
    expect(read.body.url).toEqual(expect.any(String));
    expect(read.body.expiresInSeconds).toBeLessThanOrEqual(READ_URL_TTL_SECONDS);
    expect(read.body.expiresInSeconds).toBe(3600);

    // Anonymous callers must NOT see images of a listing that is not APPROVED
    // (Req 6.12, 16.5) — the route is @Public() so this is the security boundary.
    const anon = await http().get(`/listings/${listingId}/images/${imageId}/url`);
    expect(anon.status).toBe(404);

    // Another agent must not see them either.
    const otherToken = await agentToken();
    const other = await http()
      .get(`/listings/${listingId}/images/${imageId}/url`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(other.status).toBe(404);

    // Once APPROVED, the image is publicly readable without a token (Req 10.9).
    await prisma.listing.update({
      where: { id: listingId },
      data: { status: ListingStatus.APPROVED },
    });
    const publicRead = await http().get(`/listings/${listingId}/images/${imageId}/url`);
    expect(publicRead.status).toBe(200);
    expect(publicRead.body.url).toEqual(expect.any(String));
  });

  it('prevents presigning for a listing the agent does not own (404) (Req 10.1)', async () => {
    if (!dbAvailable) return;
    const owner = await agentToken();
    const other = await agentToken();
    const listingId = await createListing(owner);
    const res = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${other}`)
      .send({ contentType: 'image/jpeg' });
    expect(res.status).toBe(404);
  });

  it('deletes an image association and queues object deletion (Req 10.6)', async () => {
    if (!dbAvailable) return;
    const token = await agentToken();
    const listingId = await createListing(token);
    const presign = await http()
      .post(`/listings/${listingId}/images/presign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentType: 'image/jpeg' });
    const { imageId, objectKey } = presign.body;
    storage.putObject(objectKey, { contentType: 'image/jpeg', sizeBytes: 1024 });
    await http()
      .post(`/listings/${listingId}/images/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({ imageId });

    const del = await http()
      .delete(`/listings/${listingId}/images/${imageId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    const stored = await prisma.listingImage.findUnique({ where: { id: imageId } });
    expect(stored?.status).toBe('DELETE_QUEUED');
    expect(stored?.listingId).toBeNull();
  });
});
