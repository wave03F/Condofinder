import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import helmet from 'helmet';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { AppConfigService } from '../../common/config/app-config.service';
import { GlobalExceptionFilter } from '../../common/filters/global-exception.filter';
import { RequestIdInterceptor } from '../../common/interceptors/request-id.interceptor';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Security hardening verification (Req 17.2, 17.3, 17.4, 17.10). Applies the
 * same helmet + CORS configuration as bootstrap and asserts headers, CORS
 * allowlisting, and that errors never leak secrets. Skipped when DB unreachable.
 */
describe('Security hardening (integration)', () => {
  let app: INestApplication;
  let dbAvailable = false;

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
    app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
    const config = app.get(AppConfigService);
    app.use(json({ limit: config.bodyLimitBytes }));
    app.use(helmet()); // Req 17.4
    app.enableCors({
      origin: (origin, callback) => {
        if (!origin || config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'), false);
      },
      credentials: true,
    }); // Req 17.3
    app.useGlobalInterceptors(new RequestIdInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('sets security headers on responses (Req 17.4)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/system/info');
    expect(res.status).toBe(200);
    // helmet defaults.
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-dns-prefetch-control']).toBeDefined();
    expect(res.headers['x-download-options']).toBe('noopen');
  });

  it('allows an allowlisted origin and reflects CORS headers (Req 17.3)', async () => {
    if (!dbAvailable) return;
    // The default .env allowlist includes http://localhost:5173.
    const res = await http().get('/system/info').set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('does not reflect a non-allowlisted origin (Req 17.3)', async () => {
    if (!dbAvailable) return;
    const res = await http().get('/system/info').set('Origin', 'https://evil.example.com');
    // Request still succeeds server-side, but the disallowed origin is not echoed.
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example.com');
  });

  it('never leaks a connection string or secrets in system info or errors (Req 17.2, 17.10)', async () => {
    if (!dbAvailable) return;
    const info = await http().get('/system/info');
    const serialized = JSON.stringify(info.body);
    expect(serialized).not.toContain('postgresql://');
    expect(serialized).not.toMatch(/JWT_ACCESS_SECRET/i);

    // A 404 error carries the canonical shape without internals.
    const notFound = await http().get('/listings/does-not-exist-xyz');
    expect(notFound.status).toBe(404);
    expect(notFound.body).toMatchObject({
      code: expect.any(String),
      requestId: expect.any(String),
    });
    expect(JSON.stringify(notFound.body)).not.toContain('postgresql://');
  });
});
