import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus, Role } from '@prisma/client';
import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../auth/password.service';

/** Change password payload (Req 3.5 revoke on change). */
export class ChangePasswordDto {
  @ApiProperty({
    example: 'correct horse battery staple',
    description: 'The current account password.',
  })
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @ApiProperty({
    example: 'another-strong-pass-456',
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
    description:
      'New password. On success, all token families are revoked (all sessions sign out).',
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `newPassword must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `newPassword must be at most ${PASSWORD_MAX_LENGTH} characters`,
  })
  newPassword!: string;
}

/** Update profile payload. Only the email may be changed in this version. */
export class UpdateProfileDto {
  @ApiProperty({
    example: 'jane.new@example.com',
    maxLength: 254,
    description: 'New email address. Case-insensitive uniqueness is enforced (409 on conflict).',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email!: string;
}

/** Self-service role change payload. USER or AGENT only (never ADMIN). */
export class ChangeRoleDto {
  @ApiProperty({
    enum: ['USER', 'AGENT'],
    example: 'AGENT',
    description: 'The role to switch to. Only USER or AGENT are accepted.',
  })
  @IsIn(['USER', 'AGENT'], { message: 'role must be USER or AGENT' })
  role!: 'USER' | 'AGENT';
}

/** Authenticated user's profile (Req 5.2). */
export class UserProfileResponse {
  @ApiProperty({ example: 'clx9a1b2c3d4e5f6g7h8i9j0k' })
  id!: string;

  @ApiProperty({ example: 'jane.doe@example.com' })
  email!: string;

  @ApiProperty({ enum: Role, example: Role.USER })
  role!: Role;

  @ApiProperty({ enum: AccountStatus, example: AccountStatus.ACTIVE })
  status!: AccountStatus;

  @ApiProperty({
    example: true,
    description: 'Whether a password is set (false for OAuth-only accounts).',
  })
  hasPassword!: boolean;

  @ApiProperty({ example: ['google'], description: 'Linked identity providers.', type: [String] })
  linkedProviders!: string[];

  @ApiProperty({ example: '2026-09-01T10:00:00.000Z' })
  createdAt!: string;
}
