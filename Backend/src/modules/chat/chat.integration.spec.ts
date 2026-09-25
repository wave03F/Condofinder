import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ListingStatus, Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Chat integration tests (Req 13): REST flows + a WebSocket round-trip. Uses the
 * full AppModule and real DB. Skipped when the database is unreachable.
 */
describe('Chat (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dbAvailable = false;
  let httpPort: number;
  let agentId: string;
  const accountIds: string[] = [];
  const tag = `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
    await app.listen(0); // ephemeral port for WebSocket client
    const server = app.getHttpServer();
    httpPort = server.address().port;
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
      const convs = await prisma.conversation.findMany({ where: { agentId } });
      const convIds = convs.map((c) => c.id);
      await prisma.chatMessage.deleteMany({ where: { conversationId: { in: convIds } } });
      await prisma.chatRead.deleteMany({ where: { conversationId: { in: convIds } } });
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

  async function seedApprovedFor(ownerAgentId: string, title: string): Promise<string> {
    const l = await prisma.listing.create({
      data: {
        agentId: ownerAgentId,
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

  it('starts a conversation with the listing agent as participant (Req 13.3)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l1`);
    const res = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ listingId });
    expect(res.status).toBe(201);
    expect(res.body.userId).toBe(user.id);
    expect(res.body.agentId).toBe(agentId);
  });

  it('sends messages over REST and returns them in history (Req 13.5, 13.9)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l2`);
    const conv = (
      await http()
        .post('/conversations')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ listingId })
    ).body;

    await http()
      .post(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ body: 'Hello agent' });

    const history = await http()
      .get(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(history.status).toBe(200);
    expect(history.body.pageSize).toBe(50); // Req 13.9 default
    expect(history.body.items.some((m: { body: string }) => m.body === 'Hello agent')).toBe(true);
  });

  it('rejects an empty or over-long message body with 422 (Req 13.5)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l3`);
    const conv = (
      await http()
        .post('/conversations')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ listingId })
    ).body;

    const empty = await http()
      .post(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ body: '' });
    expect(empty.status).toBe(422);

    const tooLong = await http()
      .post(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ body: 'a'.repeat(2001) });
    expect(tooLong.status).toBe(422);
  });

  it('forbids a non-participant from accessing the conversation with 403 (Req 13.12)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const intruder = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l4`);
    const conv = (
      await http()
        .post('/conversations')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ listingId })
    ).body;

    const res = await http()
      .get(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${intruder.token}`);
    expect(res.status).toBe(403);
  });

  it('returns messages newer than a given id via sync (Req 13.8)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l5`);
    const conv = (
      await http()
        .post('/conversations')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ listingId })
    ).body;

    const m1 = (
      await http()
        .post(`/conversations/${conv.id}/messages`)
        .set('Authorization', `Bearer ${user.token}`)
        .send({ body: 'one' })
    ).body;
    await http()
      .post(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ body: 'two' });

    const sync = await http()
      .get(`/conversations/${conv.id}/sync`)
      .set('Authorization', `Bearer ${user.token}`)
      .query({ afterMessageId: m1.id });
    expect(sync.status).toBe(200);
    const bodies = sync.body.messages.map((m: { body: string }) => m.body);
    expect(bodies).toContain('two');
    expect(bodies).not.toContain('one');
  });

  it('records a read receipt (Req 13.11)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l6`);
    const conv = (
      await http()
        .post('/conversations')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ listingId })
    ).body;
    const res = await http()
      .post(`/conversations/${conv.id}/read`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(204);
    const read = await prisma.chatRead.findUnique({
      where: { conversationId_participantId: { conversationId: conv.id, participantId: user.id } },
    });
    expect(read).not.toBeNull();
  });

  it('enforces the 30 messages/min send rate limit (Req 13.14, 13.15)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();
    const listingId = await seedApprovedFor(agentId, `${tag}-l7`);
    const conv = (
      await http()
        .post('/conversations')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ listingId })
    ).body;

    // Seed 30 messages in the current window directly.
    await prisma.chatMessage.createMany({
      data: Array.from({ length: 30 }, () => ({
        conversationId: conv.id,
        senderId: user.id,
        body: 'x',
      })),
    });

    const over = await http()
      .post(`/conversations/${conv.id}/messages`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ body: 'one too many' });
    expect(over.status).toBe(429);
    expect(over.headers['retry-after']).toBeDefined();
  });

  it('authenticates the WebSocket connection with a valid token (Req 13.1)', async () => {
    if (!dbAvailable) return;
    const user = await makeUser();

    const url = `http://127.0.0.1:${httpPort}/ws/chat`;
    const socket: Socket = io(url, {
      auth: { token: user.token },
      transports: ['websocket'],
      forceNew: true,
    });

    try {
      await new Promise<void>((resolve, reject) => {
        socket.on('connect', () => resolve());
        socket.on('connect_error', (e) => reject(e));
        setTimeout(() => reject(new Error('connect timeout')), 8000);
      });
      // A valid access token establishes an authenticated socket (Req 13.1).
      expect(socket.connected).toBe(true);
    } finally {
      socket.disconnect();
    }
  });

  it('rejects a WebSocket connection with an invalid token (Req 13.2)', async () => {
    if (!dbAvailable) return;
    const url = `http://127.0.0.1:${httpPort}/ws/chat`;
    const socket: Socket = io(url, {
      auth: { token: 'invalid' },
      transports: ['websocket'],
      forceNew: true,
    });
    try {
      const outcome = await new Promise<'disconnected' | 'connected'>((resolve) => {
        socket.on('disconnect', () => resolve('disconnected'));
        socket.on('auth_error', () => {
          /* wait for disconnect */
        });
        socket.on('connect', () => {
          // May briefly connect then be disconnected by the server.
          setTimeout(() => resolve(socket.connected ? 'connected' : 'disconnected'), 1500);
        });
        setTimeout(() => resolve(socket.connected ? 'connected' : 'disconnected'), 4000);
      });
      expect(outcome).toBe('disconnected'); // Req 13.2
    } finally {
      socket.disconnect();
    }
  });
});
