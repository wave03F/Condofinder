import { Module } from '@nestjs/common';
import { ComparisonController } from './comparison.controller';
import { ComparisonService } from './comparison.service';
import { ValueScoreService } from './value-score.service';

/**
 * Comparison module (Req 12): user-scoped comparison lists with a deterministic,
 * versioned Value_Score (Req 12.6-12.11, 20.2).
 */
@Module({
  controllers: [ComparisonController],
  providers: [ComparisonService, ValueScoreService],
  exports: [ComparisonService, ValueScoreService],
})
export class ComparisonModule {}
