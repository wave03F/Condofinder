import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MapController } from './map.controller';
import { MapService } from './map.service';

/**
 * Map module: bounds-scoped map data with clustering (Req 9), raw parameterized
 * PostGIS SQL. Imports AuthModule for optional token verification.
 */
@Module({
  imports: [AuthModule],
  controllers: [MapController],
  providers: [MapService],
  exports: [MapService],
})
export class MapModule {}
