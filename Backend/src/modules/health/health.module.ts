import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

/**
 * Health module (Req 19.2-19.4). PrismaService is available globally.
 */
@Module({
  controllers: [HealthController],
})
export class HealthModule {}
