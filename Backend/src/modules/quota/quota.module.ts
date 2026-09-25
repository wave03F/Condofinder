import { Global, Module } from '@nestjs/common';
import { QuotaService } from './quota.service';

/**
 * Global quota module (Req 10.8, 19.8, 19.9). Exposed globally so Images can
 * guard presign issuance and System can report status.
 */
@Global()
@Module({
  providers: [QuotaService],
  exports: [QuotaService],
})
export class QuotaModule {}
