import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

/**
 * Admin module (Req 15). Imports AuthModule for TokenService (revoke families on
 * suspend). OperationalLogService is provided globally via LoggingModule.
 */
@Module({
  imports: [AuthModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
