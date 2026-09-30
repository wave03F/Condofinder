import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ListingStatus } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Deals & agent reviews integration tests (phase 2). Full AppModule + real DB.
 * Skipped when the database is unreachable. Focuses on the two-party flow and
 * the anti-fraud guards (only the user reviews, only after COMPLETED, once).
 */
describe('Deals & reviews (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  const accountIds: string[] = [];
  const tag = `deal-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const password = 'a-strong-password-123';
  let agentId = '';
  let agentToken = '';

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

    // Register an agent via the public flow (self-select AGENT).
    const agentEmail = `${tag}-agent@example.com`;
    await http().post('/auth/register').send({ email: agentEmail, password, role: 'AGENT' });
    const agent = await prisma.account.findUnique({
      where: { emailLower: agentEmail.toLowerCase() },
    });
    agentId = agent!.id;
    accountIds.push(agentId);
    agentToken = (await http().post('/auth/login').send({ email: agentEmail, password })).body
      .accessToken;
  });

  afterAll(async () => {
    if (dbAvailable) {
      const convs = await prisma.conversation.findMany({ where: { agentId } });
      const convIds = convs.map((c) => c.id);
      await prisma.agentReview.deleteMany({ where: { agentId } });
      await prisma.deal.deleteMany({ where: { conversationId: { in: convIds } } });
      await prisma.chatMessage.deleteMany({ where: { conversationId: { in: convIds } } });
      await prisma.conversation.deleteMany({ where: { agentId } });
      await prisma.listing.deleteMany({ where: { agentId } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    }
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function makeUser(): Promise<{ id: string; token: string }> {
    const email = `${tag}-u-${Math.random().toString(36).slice(2)}@example.com`;
    await http().post('/auth/register').send({ email, password });
    const acc = await prisma.account.findUnique({ where: { emailLower: email.toLowerCase() } });
    accountIds.push(acc!.id);
    const token = (await http().post('/auth/login').send({ email, password })).body.accessToken;
    return { id: acc!.id, token };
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

  /** Creates a conversation between a fresh user and the agent for a listing. */
  async function newConversation(): Promise<{
    user: { id: string; token: string };
    convId: string;
  }> {
    const user = await makeUser();
    const listingId = await seedApproved(`${tag}-l-${Math.random().toString(36).slice(2)}`);
    const conv = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ listingId });
    return { user, convId: conv.body.id };
  }

  it('runs the full flow: agent proposes -> user confirms -> user reviews', async () => {
    if (!dbAvailable) return;
    const { user, convId } = await newConversation();

    const propose = await http()
      .post(`/conversations/${convId}/deal`)
      .set('Authorization', `Bearer ${agentToken}`);
    expect(propose.status).toBe(200);
    expect(propose.body.status).toBe('PENDING_CONFIRMATION');
    const dealId = propose.body.id;

    const confirm = await http()
      .post(`/deals/${dealId}/confirm`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(confirm.status).toBe(200);
    expect(confirm.body.status).toBe('COMPLETED');

    const review = await http()
      .post(`/deals/${dealId}/review`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ rating: 5, comment: 'Great agent' });
    expect(review.status).toBe(201);
    expect(review.body.rating).toBe(5);

    const rating = await http().get(`/agents/${agentId}/rating`);
    expect(rating.status).toBe(200);
    expect(rating.body.count).toBeGreaterThanOrEqual(1);
    expect(rating.body.average).toBeGreaterThanOrEqual(1);
  });

  it('blocks reviewing before the deal is completed (422)', async () => {
    if (!dbAvailable) return;
    const { user, convId } = await newConversation();
    const dealId = (
      await http().post(`/conversations/${convId}/deal`).set('Authorization', `Bearer ${agentToken}`)
    ).body.id;

    const review = await http()
      .post(`/deals/${dealId}/review`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ rating: 4 });
    expect(review.status).toBe(422);
  });

  it('does not let the agent review (only the user can) — 422', async () => {
    if (!dbAvailable) return;
    const { user, convId } = await newConversation();
    const dealId = (
      await http().post(`/conversations/${convId}/deal`).set('Authorization', `Bearer ${agentToken}`)
    ).body.id;
    await http().post(`/deals/${dealId}/confirm`).set('Authorization', `Bearer ${user.token}`);

    const agentReview = await http()
      .post(`/deals/${dealId}/review`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ rating: 5 });
    expect(agentReview.status).toBe(422);
  });

  it('rejects a second review for the same deal (409)', async () => {
    if (!dbAvailable) return;
    const { user, convId } = await newConversation();
    const dealId = (
      await http().post(`/conversations/${convId}/deal`).set('Authorization', `Bearer ${agentToken}`)
    ).body.id;
    await http().post(`/deals/${dealId}/confirm`).set('Authorization', `Bearer ${user.token}`);
    await http()
      .post(`/deals/${dealId}/review`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ rating: 5 });

    const second = await http()
      .post(`/deals/${dealId}/review`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ rating: 3 });
    expect(second.status).toBe(409);
  });

  it('rejects an out-of-range rating (422)', async () => {
    if (!dbAvailable) return;
    const { user, convId } = await newConversation();
    const dealId = (
      await http().post(`/conversations/${convId}/deal`).set('Authorization', `Bearer ${agentToken}`)
    ).body.id;
    await http().post(`/deals/${dealId}/confirm`).set('Authorization', `Bearer ${user.token}`);

    const bad = await http()
      .post(`/deals/${dealId}/review`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ rating: 9 });
    expect(bad.status).toBe(422);
  });

  it('only an agent role can propose (a USER gets 403)', async () => {
    if (!dbAvailable) return;
    const { user, convId } = await newConversation();
    const res = await http()
      .post(`/conversations/${convId}/deal`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(403);
  });
});
