import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ImagesController } from './images.controller';
import { ImagesService } from './images.service';
import { R2Storage } from './storage/r2-storage';
import { OBJECT_STORAGE } from './storage/object-storage';

/**
 * Images module: presigned upload/confirm/read for listing images on
 * Cloudflare R2 (Req 10). The storage backend is bound via OBJECT_STORAGE so it
 * can be swapped/stubbed. AuthModule is imported for optional token
 * verification on the public read-URL route.
 */
@Module({
  imports: [AuthModule],
  controllers: [ImagesController],
  providers: [ImagesService, { provide: OBJECT_STORAGE, useClass: R2Storage }],
  exports: [ImagesService, OBJECT_STORAGE],
})
export class ImagesModule {}
