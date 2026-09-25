import { PrismaService } from '../prisma/prisma.service';
import { SearchLogService } from './search-log.service';

describe('SearchLogService (Req 14)', () => {
  let created: Record<string, unknown> | undefined;
  let service: SearchLogService;

  beforeEach(() => {
    created = undefined;
    const prismaStub = {
      searchLog: {
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          created = data;
          return data;
        }),
      },
    } as unknown as PrismaService;
    service = new SearchLogService(prismaStub);
  });

  it('truncates the query to 200 characters (Req 14.2)', async () => {
    await service.log({
      searchType: 'listing_search',
      filters: {},
      query: 'a'.repeat(500),
      totalResults: 0,
      durationMs: 1,
    });
    expect((created?.query as string).length).toBe(200);
  });

  it('stores a one-way hash of the account id, not the plaintext (Req 14.1)', async () => {
    const accountId = 'account-12345';
    await service.log({
      searchType: 'listing_search',
      filters: {},
      query: null,
      totalResults: 0,
      durationMs: 1,
      accountId,
    });
    expect(created?.hashedAccountId).toBeDefined();
    expect(created?.hashedAccountId).not.toBe(accountId);
    // SHA-256 hex is 64 chars.
    expect((created?.hashedAccountId as string).length).toBe(64);
  });

  it('leaves hashedAccountId null for anonymous searches', async () => {
    await service.log({
      searchType: 'listing_search',
      filters: {},
      query: 'hello',
      totalResults: 0,
      durationMs: 1,
    });
    expect(created?.hashedAccountId).toBeNull();
  });
});
