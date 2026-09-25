import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

/**
 * Search module: manual text + structured search with cursor pagination (Req 7)
 * and Search_Log recording (Req 14). Imports AuthModule for optional token
 * verification (to attribute searches to a hashed account id).
 */
@Module({
  imports: [AuthModule],
  controllers: [SearchController],
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
