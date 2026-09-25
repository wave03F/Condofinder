/**
 * Generates `openapi.json` from the live Nest application without starting an
 * HTTP server. Run with: `npm run openapi:export`.
 *
 * Loads .env (via jest.setup-style dotenv) so ConfigModule validation passes.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'fs';
import { config as loadEnv } from 'dotenv';
import { AppModule } from '../src/app.module';
import { buildOpenApiDocument } from '../src/common/swagger/setup-swagger';

loadEnv();

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  const document = buildOpenApiDocument(app);
  writeFileSync('openapi.json', JSON.stringify(document, null, 2));
  // eslint-disable-next-line no-console
  console.log(`openapi.json written (${document.paths ? Object.keys(document.paths).length : 0} paths)`);
  await app.close();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
