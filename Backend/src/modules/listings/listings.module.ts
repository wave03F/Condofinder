import { Module } from '@nestjs/common';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';

/**
 * Listings module: lifecycle, ownership, and moderation (Req 6, 18).
 * OperationalLogService is provided globally via LoggingModule.
 */
@Module({
  controllers: [ListingsController],
  providers: [ListingsService],
  exports: [ListingsService],
})
export class ListingsModule {}
