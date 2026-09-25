import { Body, Controller, Get, INestApplication, Post, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import { IsEmail, IsInt, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import request from 'supertest';
import { AppError } from '../errors/app-error';
import { ErrorCode } from '../errors/error-code.enum';
import { GlobalExceptionFilter } from './global-exception.filter';
import { RequestIdInterceptor, REQUEST_ID_HEADER } from '../interceptors/request-id.interceptor';

class SampleDto {
  @IsEmail()
  email!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  age!: number;
}

@Controller('t')
class TestController {
  @Post('validate')
  validate(@Body() dto: SampleDto): { ok: boolean; email: string } {
    return { ok: true, email: dto.email };
  }

  @Get('unauthorized')
  unauthorized(): never {
    throw AppError.unauthorized();
  }

  @Get('forbidden')
  forbidden(): never {
    throw AppError.forbidden();
  }

  @Get('not-found')
  notFound(): never {
    throw AppError.notFound();
  }

  @Get('conflict')
  conflict(): never {
    throw AppError.conflict('Email already registered');
  }

  @Get('rate-limited')
  rateLimited(): never {
    throw AppError.rateLimited(30);
  }

  @Get('boom')
  boom(): never {
    throw new Error('internal secret detail: password=hunter2');
  }
}

describe('GlobalExceptionFilter (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestController],
    }).compile();

    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(json({ limit: 1024 })); // 1KB to exercise payload-too-large
    app.useGlobalInterceptors(new RequestIdInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const expectErrorShape = (body: Record<string, unknown>, code: ErrorCode) => {
    expect(body).toMatchObject({
      code,
      message: expect.any(String),
      fieldErrors: expect.any(Object),
      requestId: expect.any(String),
      timestamp: expect.any(String),
    });
  };

  it('returns 422 VALIDATION_FAILED with fieldErrors for invalid body (Req 16.1, 16.4)', async () => {
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .send({ email: 'not-an-email', age: 999 });
    expect(res.status).toBe(422);
    expectErrorShape(res.body, ErrorCode.VALIDATION_FAILED);
    expect(Object.keys(res.body.fieldErrors).length).toBeGreaterThan(0);
  });

  it('returns 422 for unknown/forbidden fields (Req 16.2)', async () => {
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .send({ email: 'a@b.com', age: 30, hacker: true });
    expect(res.status).toBe(422);
    expectErrorShape(res.body, ErrorCode.VALIDATION_FAILED);
  });

  it('returns 400 MALFORMED_JSON for invalid JSON (Req 16.3)', async () => {
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .set('Content-Type', 'application/json')
      .send('{ bad json ');
    expect(res.status).toBe(400);
    expectErrorShape(res.body, ErrorCode.MALFORMED_JSON);
  });

  it('returns 413 PAYLOAD_TOO_LARGE for oversized body (Req 16.7)', async () => {
    const big = 'x'.repeat(5000);
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.com', age: 1, note: big }));
    expect(res.status).toBe(413);
    expectErrorShape(res.body, ErrorCode.PAYLOAD_TOO_LARGE);
  });

  it('maps AppError.unauthorized to 401 (Req 5.6)', async () => {
    const res = await request(app.getHttpServer()).get('/t/unauthorized');
    expect(res.status).toBe(401);
    expectErrorShape(res.body, ErrorCode.UNAUTHORIZED);
  });

  it('maps AppError.forbidden to 403 (Req 5.5)', async () => {
    const res = await request(app.getHttpServer()).get('/t/forbidden');
    expect(res.status).toBe(403);
    expectErrorShape(res.body, ErrorCode.FORBIDDEN);
  });

  it('maps AppError.notFound to 404 (Req 16.5)', async () => {
    const res = await request(app.getHttpServer()).get('/t/not-found');
    expect(res.status).toBe(404);
    expectErrorShape(res.body, ErrorCode.NOT_FOUND);
  });

  it('maps AppError.conflict to 409', async () => {
    const res = await request(app.getHttpServer()).get('/t/conflict');
    expect(res.status).toBe(409);
    expectErrorShape(res.body, ErrorCode.CONFLICT);
  });

  it('sets Retry-After header on 429 (Req 17.8)', async () => {
    const res = await request(app.getHttpServer()).get('/t/rate-limited');
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBe('30');
    expectErrorShape(res.body, ErrorCode.RATE_LIMITED);
  });

  it('returns 500 INTERNAL_ERROR without leaking details (Req 17.10)', async () => {
    const res = await request(app.getHttpServer()).get('/t/boom');
    expect(res.status).toBe(500);
    expectErrorShape(res.body, ErrorCode.INTERNAL_ERROR);
    // The internal secret / stack must never reach the client.
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('echoes a requestId header on every response (Req 16.4)', async () => {
    const res = await request(app.getHttpServer()).get('/t/not-found');
    expect(res.headers[REQUEST_ID_HEADER]).toBeDefined();
    expect(res.body.requestId).toBe(res.headers[REQUEST_ID_HEADER]);
  });
});
