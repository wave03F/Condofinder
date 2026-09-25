import { Module } from '@nestjs/common';
import { ComparisonModule } from '../comparison/comparison.module';
import { SystemController } from './system.controller';

/**
 * System module (Req 1.6, 14.10, 19.10, 20.3-20.5). Imports ComparisonModule to
 * expose the deterministic Value_Score formula metadata (Req 12.8).
 */
@Module({
  imports: [ComparisonModule],
  controllers: [SystemController],
})
export class SystemModule {}
