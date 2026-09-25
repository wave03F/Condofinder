import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/**
 * Users module: authenticated self-service (profile, password, unlink) (Req 5.2,
 * 3.5, 4.8). Depends on AuthModule for password change and Google unlink logic.
 */
@Module({
  imports: [AuthModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
