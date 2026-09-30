import { Module } from '@nestjs/common';
import { DealsController } from './deals.controller';
import { DealsService } from './deals.service';

/**
 * Deals & agent reviews (phase 2). Deals grow from conversations; only a
 * completed deal's user may review the agent (two-party confirmation prevents
 * fabricated reviews).
 */
@Module({
  controllers: [DealsController],
  providers: [DealsService],
  exports: [DealsService],
})
export class DealsModule {}
