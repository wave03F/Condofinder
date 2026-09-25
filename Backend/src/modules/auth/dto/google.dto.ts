import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH } from '../password.service';

/** Google sign-in payload carrying the Google id_token (Req 4.1). */
export class GoogleSignInDto {
  @ApiProperty({
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6IjF...google-id-token',
    maxLength: 4096,
    description:
      'A Google-issued OIDC id_token. Its email must be verified. A verified email that matches an existing local account returns a link challenge instead of tokens.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  idToken!: string;
}

/** Confirm a pending account-link challenge with the account password (Req 4.4). */
export class GoogleLinkConfirmDto {
  @ApiProperty({
    example: 'a1B2c3D4e5F6...opaque-link-challenge',
    maxLength: 512,
    description:
      'The `challenge` value returned by POST /auth/google when a link is required. Valid for 10 minutes.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  challenge!: string;

  @ApiProperty({
    example: 'correct horse battery staple',
    description:
      'The existing local account password, to prove ownership before linking the Google identity.',
  })
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}
