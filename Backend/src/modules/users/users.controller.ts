import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiConflict,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { AuthService } from '../auth/auth.service';
import { GoogleOAuthService } from '../auth/google/google-oauth.service';
import { ChangePasswordDto, ChangeRoleDto, UpdateProfileDto, UserProfileResponse } from './dto/users.dto';
import { UsersService, UserProfile } from './users.service';
import { Role } from '@prisma/client';

/**
 * User self-service endpoints (Req 5.2). All routes require authentication (the
 * global JwtAuthGuard applies) and operate only on the caller's own account.
 * Mutations use the mutation rate-limit bucket (Req 17.7).
 */
@ApiTags('Users')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('users')
@Throttle({ [THROTTLE_MUTATION]: {} })
@SkipThrottle({ auth: true, search: true, chat: true })
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
    private readonly google: GoogleOAuthService,
  ) {}

  @Get('me')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get my profile',
    description: 'Returns the authenticated account profile.',
  })
  @ApiResponse({ status: 200, description: 'The profile.', type: UserProfileResponse })
  async getMe(@CurrentUser('id') userId: string): Promise<UserProfile> {
    return this.users.getProfile(userId);
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Update my email',
    description: 'Changes the account email. Case-insensitive uniqueness is enforced.',
  })
  @ApiResponse({ status: 200, description: 'Updated profile.', type: UserProfileResponse })
  @ApiConflict()
  @ApiUnprocessable()
  async updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    return this.users.updateEmail(userId, dto.email);
  }

  @Patch('me/role')
  @ApiOperation({
    summary: 'Change my role (USER/AGENT)',
    description:
      'Self-service switch between USER and AGENT. ADMIN is never accepted; admins cannot change their role here (409). Used after Google sign-up and from account settings.',
  })
  @ApiResponse({ status: 200, description: 'Updated profile.', type: UserProfileResponse })
  @ApiConflict()
  @ApiUnprocessable()
  async changeRole(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangeRoleDto,
  ): Promise<UserProfile> {
    return this.users.changeOwnRole(userId, dto.role as Role);
  }

  @Patch('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Change my password',
    description:
      'Verifies the current password and sets a new one. On success, all token families are revoked — every existing session must re-authenticate.',
  })
  @ApiResponse({ status: 204, description: 'Password changed; sessions revoked.' })
  @ApiUnprocessable()
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    // Revokes all token families on success (Req 3.5).
    await this.auth.changePassword(userId, dto.currentPassword, dto.newPassword);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Request deletion of my account',
    description:
      'Marks the account for deletion (status DELETION_PENDING) and revokes all sessions immediately. Personal data is anonymized by the retention job after a 30-day window. Idempotent.',
  })
  @ApiResponse({ status: 204, description: 'Account scheduled for deletion; sessions revoked.' })
  async deleteMe(@CurrentUser('id') userId: string): Promise<void> {
    await this.auth.requestAccountDeletion(userId);
  }

  @Delete('me/google')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Unlink my Google identity',
    description:
      'Removes the linked Google identity. Blocked if it is the only remaining sign-in method.',
  })
  @ApiResponse({ status: 204, description: 'Google identity unlinked.' })
  @ApiNotFound()
  @ApiConflict()
  async unlinkGoogle(@CurrentUser('id') userId: string): Promise<void> {
    // Keeps at least one sign-in method (Req 4.8).
    await this.google.unlink(userId);
  }
}
