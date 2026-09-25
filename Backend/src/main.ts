import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { writeFileSync } from 'fs';
import { AppModule } from './app.module';
import { AppConfigService } from './common/config/app-config.service';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor';
import { HttpsEnforcementMiddleware } from './common/security/https-enforcement.middleware';
import { buildOpenApiDocument, setupSwagger } from './common/swagger/setup-swagger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Body parser is configured explicitly below to enforce the size limit.
    bodyParser: false,
  });

  const config = app.get(AppConfigService);

  // Trust the TLS-terminating proxy (Render) so req.ip and x-forwarded-proto
  // are honored for rate limiting and HTTPS enforcement.
  app.set('trust proxy', 1);

  // Enforce HTTPS/WSS outside local development (Req 17.1).
  const httpsEnforcement = new HttpsEnforcementMiddleware(config);
  app.use(
    (
      req: Parameters<HttpsEnforcementMiddleware['use']>[0],
      res: Parameters<HttpsEnforcementMiddleware['use']>[1],
      next: Parameters<HttpsEnforcementMiddleware['use']>[2],
    ) => {
      try {
        httpsEnforcement.use(req, res, next);
      } catch (err) {
        next(err as Error);
      }
    },
  );

  // Global route prefix -> /api/... (Req 1.6: version is exposed via
  // GET /api/system/info and the X-API-Version response header, not the path).
  app.setGlobalPrefix('api');

  // Security headers for browser-called REST API (Req 17.4). The CSP is relaxed
  // just enough for the self-hosted Swagger UI assets to load.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    }),
  );

  // JSON request body limit 1 MB; image uploads go through presigned URLs (Req 16.7)
  const bodyLimit = config.bodyLimitBytes;
  app.use(json({ limit: bodyLimit }));
  app.use(urlencoded({ extended: true, limit: bodyLimit }));

  // CORS allowlist from environment configuration (Req 17.3, 19.6)
  const allowedOrigins = config.corsOrigins;
  app.enableCors({
    origin: (origin, callback) => {
      // Allow non-browser clients (no origin header) and any allowlisted origin.
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS policy'), false);
    },
    credentials: true,
  });

  // Global validation: reject unknown fields before business logic (Req 16.1, 16.2)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // requestId on every request + response header (Req 16.4)
  app.useGlobalInterceptors(new RequestIdInterceptor());

  // Canonical error format for all errors (Req 16.4, 17.10)
  app.useGlobalFilters(new GlobalExceptionFilter());

  // OpenAPI: export to file when requested, otherwise mount Swagger UIs
  // (English at /api/docs, Thai at /api/docs/th) with a language switch button.
  if (process.env.OPENAPI_EXPORT) {
    const openApiDocument = buildOpenApiDocument(app);
    writeFileSync('openapi.json', JSON.stringify(openApiDocument, null, 2));
    // eslint-disable-next-line no-console
    console.log('OpenAPI spec written to openapi.json');
    await app.close();
    return;
  }
  setupSwagger(app);

  await app.listen(config.port);
}

void bootstrap();
