import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../password.service';

/** Roles a user may self-select at registration. ADMIN is intentionally excluded. */
export const REGISTERABLE_ROLES = ['USER', 'AGENT'] as const;
export type RegisterableRole = (typeof REGISTERABLE_ROLES)[number];

/** Registration payload (Req 2.1, 2.3). */
export class RegisterDto {
  @ApiProperty({
    example: 'jane.doe@example.com',
    maxLength: 254,
    description: 'Email address. Uniqueness is case-insensitive; a duplicate returns 409.',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    example: 'correct horse battery staple',
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
    description: `Password, ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters. Stored as an argon2id hash.`,
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `password must be at most ${PASSWORD_MAX_LENGTH} characters`,
  })
  password!: string;

  @ApiPropertyOptional({
    enum: REGISTERABLE_ROLES,
    default: 'USER',
    description:
      'Account role to create. Only USER or AGENT may be self-selected; ADMIN is never accepted here. Defaults to USER.',
  })
  @IsOptional()
  @IsIn(REGISTERABLE_ROLES, { message: 'role must be either USER or AGENT' })
  role?: RegisterableRole;
}

/** Login payload (Req 2.5, 2.6). */
export class LoginDto {
  @ApiProperty({ example: 'jane.doe@example.com', maxLength: 254 })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    example: 'correct horse battery staple',
    description:
      'The same generic 401 is returned for an unknown email and a wrong password (no account enumeration).',
  })
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

/** Refresh payload (Req 3.1). */
export class RefreshDto {
  @ApiProperty({
    example: 'v4.public.eyJhbGciOi...rotating-opaque-refresh-token',
    maxLength: 512,
    description: 'The rotating refresh token from the previous login/refresh response.',
  })
  @IsString()
  @MaxLength(512)
  refreshToken!: string;
}

/** Logout payload (Req 2.7). */
export class LogoutDto {
  @ApiProperty({
    example: 'v4.public.eyJhbGciOi...rotating-opaque-refresh-token',
    maxLength: 512,
    description: 'Refresh token whose entire token family will be revoked.',
  })
  @IsString()
  @MaxLength(512)
  refreshToken!: string;
}
