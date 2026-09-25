import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SpatialController } from './spatial.controller';
import { SpatialService } from './spatial.service';

/**
 * Spatial module: radius and nearest-transit search via raw parameterized
 * PostGIS SQL (Req 8, 18). Imports AuthModule for optional token verification.
 */
@Module({
  imports: [AuthModule],
  controllers: [SpatialController],
  providers: [SpatialService],
  exports: [SpatialService],
})
export class SpatialModule {}
