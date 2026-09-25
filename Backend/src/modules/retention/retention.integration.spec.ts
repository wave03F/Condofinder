import { AccountStatus, ImageStatus, Role } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InMemoryStorage } from '../images/storage/in-memory-storage';
import { OBJECT_STORAGE } from '../images/storage/object-storage';
import { RetentionService } from './retention.service';

/**
 * Retention integration tests (Req 14.4-14.8, 10.6-10.7, 17.9). Seeds backdated
 * records and calls each cleanup method directly. Skipped when DB unreachable.
 */
describe('Retention (integration)', () => {
  let prisma: PrismaService;
  let retention: RetentionService;
  const storage = new InMemoryStorage();
  let dbAvailable = false;
  let agentId: string;
  const accountIds: string[] = [];
  const tag = `ret-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);
  const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);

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
    // No HTTP server needed; just resolve providers.
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    retention = moduleRef.get(RetentionService);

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
    if (dbAvailable && prisma) {
      await prisma.listingImage.deleteMany({ where: { objectKey: { startsWith: `${tag}-` } } });
      await prisma.listing.deleteMany({ where: { agentId } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
      await prisma.$disconnect();
    }
  });

  it('purges Search_Log entries older than 180 days (Req 14.4)', async () => {
    if (!dbAvailable) return;
    const old = await prisma.searchLog.create({
      data: { searchType: `${tag}-old`, filters: {}, totalResults: 0, durationMs: 1 },
    });
    await prisma.searchLog.update({ where: { id: old.id }, data: { createdAt: daysAgo(200) } });

    await retention.purgeSearchLogs();
    const found = await prisma.searchLog.findUnique({ where: { id: old.id } });
    expect(found).toBeNull();
  });

  it('anonymizes Chat_Messages older than 365 days (Req 14.5)', async () => {
    if (!dbAvailable) return;
    // Build a minimal conversation to attach a message.
    const user = await prisma.account.create({
      data: {
        email: `${tag}-u@example.com`,
        emailLower: `${tag}-u@example.com`,
        passwordHash: 'x',
        role: Role.USER,
      },
    });
    accountIds.push(user.id);
    const conv = await prisma.conversation.create({
      data: { userId: user.id, agentId, listingId: null },
    });
    const msg = await prisma.chatMessage.create({
      data: { conversationId: conv.id, senderId: user.id, body: 'secret content' },
    });
    await prisma.chatMessage.update({ where: { id: msg.id }, data: { createdAt: daysAgo(400) } });

    await retention.anonymizeOldChatMessages();
    const after = await prisma.chatMessage.findUnique({ where: { id: msg.id } });
    expect(after?.body).toBe(''); // Req 14.5 anonymized
    // cleanup
    await prisma.chatMessage.deleteMany({ where: { conversationId: conv.id } });
    await prisma.conversation.delete({ where: { id: conv.id } });
  });

  it('purges Operational_Log entries older than 30 days (Req 14.6)', async () => {
    if (!dbAvailable) return;
    const log = await prisma.operationalLog.create({ data: { action: `${tag}-op` } });
    await prisma.operationalLog.update({ where: { id: log.id }, data: { createdAt: daysAgo(40) } });

    await retention.purgeOperationalLogs();
    expect(await prisma.operationalLog.findUnique({ where: { id: log.id } })).toBeNull();
  });

  it('purges IP-bearing records older than 30 days (Req 17.9)', async () => {
    if (!dbAvailable) return;
    const attempt = await prisma.loginAttempt.create({
      data: { emailLower: `${tag}-ip@example.com`, success: false, ip: '203.0.113.7' },
    });
    await prisma.loginAttempt.update({
      where: { id: attempt.id },
      data: { createdAt: daysAgo(40) },
    });

    await retention.purgeIpData();
    expect(await prisma.loginAttempt.findUnique({ where: { id: attempt.id } })).toBeNull();
  });

  it('queues orphan images (>24h unbound) and deletes queued objects (Req 10.6, 10.7)', async () => {
    if (!dbAvailable) return;
    const orphan = await prisma.listingImage.create({
      data: {
        listingId: null,
        objectKey: `${tag}-orphan`,
        contentType: 'image/jpeg',
        sizeBytes: 100,
        status: ImageStatus.PENDING,
      },
    });
    await prisma.listingImage.update({
      where: { id: orphan.id },
      data: { createdAt: hoursAgo(25) },
    });
    storage.putObject(`${tag}-orphan`, { contentType: 'image/jpeg', sizeBytes: 100 });

    const queued = await retention.queueOrphanImages();
    expect(queued).toBeGreaterThanOrEqual(1); // Req 10.7
    const afterQueue = await prisma.listingImage.findUnique({ where: { id: orphan.id } });
    expect(afterQueue?.status).toBe(ImageStatus.DELETE_QUEUED);

    const deleted = await retention.processImageDeletions();
    expect(deleted).toBeGreaterThanOrEqual(1); // Req 10.6
    expect(await prisma.listingImage.findUnique({ where: { id: orphan.id } })).toBeNull();
    expect(await storage.headObject(`${tag}-orphan`)).toBeNull();
  });

  it('anonymizes PII for accounts pending deletion past 30 days (Req 14.7)', async () => {
    if (!dbAvailable) return;
    const acc = await prisma.account.create({
      data: {
        email: `${tag}-del@example.com`,
        emailLower: `${tag}-del@example.com`,
        passwordHash: 'secret-hash',
        role: Role.USER,
        status: AccountStatus.DELETION_PENDING,
      },
    });
    accountIds.push(acc.id);
    await prisma.$executeRaw`UPDATE "Account" SET "updatedAt" = ${daysAgo(31)} WHERE id = ${acc.id}`;

    await retention.anonymizeDeletedAccounts();
    const after = await prisma.account.findUnique({ where: { id: acc.id } });
    expect(after?.passwordHash).toBeNull(); // PII removed (Req 14.7)
    expect(after?.email).toContain('deleted+');
    expect(after?.emailLower).not.toBe(`${tag}-del@example.com`);
  });

  it('runs the full retention cycle and returns a report', async () => {
    if (!dbAvailable) return;
    const report = await retention.runAll();
    expect(report).toMatchObject({
      searchLogsDeleted: expect.any(Number),
      chatMessagesAnonymized: expect.any(Number),
      operationalLogsDeleted: expect.any(Number),
      ipRecordsDeleted: expect.any(Number),
      orphansQueued: expect.any(Number),
      objectsDeleted: expect.any(Number),
      accountsAnonymized: expect.any(Number),
    });
  });
});
