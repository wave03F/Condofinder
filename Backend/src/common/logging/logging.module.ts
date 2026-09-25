import { Global, Module } from '@nestjs/common';
import { OperationalLogService } from './operational-log.service';
import { SearchLogService } from './search-log.service';

/**
 * Global logging module exposing shared OperationalLogService (Req 5.7, 15.7)
 * and SearchLogService (Req 14) to any feature module.
 */
@Global()
@Module({
  providers: [OperationalLogService, SearchLogService],
  exports: [OperationalLogService, SearchLogService],
})
export class LoggingModule {}
