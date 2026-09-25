import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';

/** Token pair returned by login / refresh / Google sign-in (Req 2.5, 3.1). */
export class TokenPairResponse {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJja...jwt-access-token' })
  accessToken!: string;

  @ApiProperty({ example: 'a1B2c3D4e5F6...rotating-opaque-refresh-token' })
  refreshToken!: string;

  @ApiProperty({
    example: '2026-09-23T07:26:05.000Z',
    description: 'Access token expiry (15 minutes).',
  })
  accessTokenExpiresAt!: string;

  @ApiProperty({
    example: '2026-10-23T07:11:05.000Z',
    description: 'Refresh token expiry (30 days).',
  })
  refreshTokenExpiresAt!: string;
}

/** Account summary returned by registration (Req 2.1). */
export class RegisterResponse {
  @ApiProperty({ example: 'clx9a1b2c3d4e5f6g7h8i9j0k' })
  id!: string;

  @ApiProperty({ example: 'jane.doe@example.com' })
  email!: string;

  @ApiProperty({ enum: Role, example: Role.USER })
  role!: Role;
}

/**
 * Google sign-in result — either tokens (authenticated) or a link challenge
 * (the email matches an existing local account) (Req 4.1, 4.3).
 */
export class GoogleSignInResponse {
  @ApiProperty({
    example: 'authenticated',
    enum: ['authenticated', 'link_challenge_required'],
    description:
      '`authenticated` includes the token pair; `link_challenge_required` includes `challenge` + `email`.',
  })
  status!: string;

  @ApiProperty({ required: false, example: 'eyJhbGciOiJIUzI1NiJ9...jwt-access-token' })
  accessToken?: string;

  @ApiProperty({ required: false, example: 'a1B2c3D4e5F6...rotating-opaque-refresh-token' })
  refreshToken?: string;

  @ApiProperty({ required: false, example: '2026-09-23T07:26:05.000Z' })
  accessTokenExpiresAt?: string;

  @ApiProperty({ required: false, example: '2026-10-23T07:11:05.000Z' })
  refreshTokenExpiresAt?: string;

  @ApiProperty({ required: false, example: 'a1B2c3D4e5F6...opaque-link-challenge' })
  challenge?: string;

  @ApiProperty({ required: false, example: 'jane.doe@example.com' })
  email?: string;
}
