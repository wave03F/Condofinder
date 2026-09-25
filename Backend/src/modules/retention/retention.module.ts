import { Module } from '@nestjs/common';
import { ImagesModule } from '../images/images.module';
import { RetentionService } from './retention.service';

/**
 * Retention module (Req 14.4-14.8, 10.6-10.7, 17.9): scheduled data cleanup.
 * Imports ImagesModule for the OBJECT_STORAGE binding used to delete R2 objects.
 */
@Module({
  imports: [ImagesModule],
  providers: [RetentionService],
  exports: [RetentionService],
})
export class RetentionModule {}
