import { Body, Controller, Ip, Post, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Public } from '../../common/auth/public.decorator';
import {
  ApiBadRequest,
  ApiConflict,
  ApiRateLimited,
  ApiUnauthorized,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { AuthService } from './auth.service';
import { LoginDto, LogoutDto, RefreshDto, RegisterDto } from './dto/auth.dto';
import { GoogleSignInResponse, RegisterResponse, TokenPairResponse } from './dto/auth-response.dto';
import { GoogleLinkConfirmDto, GoogleSignInDto } from './dto/google.dto';
import { GoogleOAuthService } from './google/google-oauth.service';
import { GoogleSignInStatus } from './google/google.types';
import { TokenPair } from './auth.types';
import { THROTTLE_AUTH } from '../../common/throttler/throttler-config.service';

interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

function toTokenResponse(pair: TokenPair): TokenResponse {
  return {
    accessToken: pair.accessToken,
    refreshToken: pair.refreshToken,
    accessTokenExpiresAt: pair.accessTokenExpiresAt.toISOString(),
    refreshTokenExpiresAt: pair.refreshTokenExpiresAt.toISOString(),
  };
}

/**
 * Authentication endpoints (Req 2, 3). Rate limiting for this group (10/min/IP,
 * Req 17.5) is wired centrally in a later task.
 */
@ApiTags('Auth')
@ApiRateLimited()
@Controller('auth')
// All auth endpoints are public — they establish authentication (Req 5.6).
@Public()
// Auth group is limited to 10 requests/min/IP (Req 17.5); other buckets are
// skipped so the global guard does not double-count these routes.
@Throttle({ [THROTTLE_AUTH]: {} })
@SkipThrottle({ search: true, mutation: true, chat: true })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly google: GoogleOAuthService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register a new user account',
    description:
      'Creates a local account as USER or AGENT (self-selected; ADMIN is never accepted). Email uniqueness is case-insensitive. Use this before `POST /auth/login`.',
  })
  @ApiResponse({ status: 201, description: 'Account created.', type: RegisterResponse })
  @ApiConflict()
  @ApiUnprocessable()
  @ApiBadRequest()
  async register(@Body() dto: RegisterDto) {
    const account = await this.auth.register(dto.email, dto.password, dto.role as Role | undefined);
    return { id: account.id, email: account.email, role: account.role };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log in with email and password',
    description:
      'Returns a short-lived access token (15m) and a rotating refresh token (30d). Returns the same generic 401 for an unknown email or a wrong password. After 10 failures in 15 minutes the account is locked for 15 minutes.',
  })
  @ApiResponse({ status: 200, description: 'Authenticated.', type: TokenPairResponse })
  @ApiUnauthorized()
  @ApiUnprocessable()
  async login(@Body() dto: LoginDto, @Ip() ip: string): Promise<TokenResponse> {
    const pair = await this.auth.login(dto.email, dto.password, ip);
    return toTokenResponse(pair);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate the refresh token',
    description:
      'Exchanges a valid refresh token for a new token pair and revokes the old one. Presenting an already-rotated or revoked token is treated as theft and revokes the entire token family.',
  })
  @ApiResponse({ status: 200, description: 'New token pair issued.', type: TokenPairResponse })
  @ApiUnauthorized()
  async refresh(@Body() dto: RefreshDto): Promise<TokenResponse> {
    const pair = await this.auth.refresh(dto.refreshToken);
    return toTokenResponse(pair);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Log out (revoke the session token family)',
    description: 'Revokes the entire token family the given refresh token belongs to. Idempotent.',
  })
  @ApiResponse({ status: 204, description: 'Session revoked.' })
  async logout(@Body() dto: LogoutDto): Promise<void> {
    await this.auth.logout(dto.refreshToken);
  }

  /**
   * Google sign-in (Req 4). Returns tokens when authenticated, or a link
   * challenge when the email matches an existing Local_Account (Req 4.3).
   */
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in with Google (OAuth)',
    description:
      'Verifies a Google id_token. A brand-new verified email creates a `user` and returns tokens. An already-linked Google id signs in (role unchanged). A verified email matching an existing local account returns `status: link_challenge_required` with a 10-minute `challenge` to confirm via `POST /auth/google/link/confirm`.',
  })
  @ApiResponse({
    status: 200,
    description: 'Authenticated, or a link challenge is required.',
    type: GoogleSignInResponse,
  })
  @ApiUnauthorized()
  async google_(@Body() dto: GoogleSignInDto) {
    const result = await this.google.signIn(dto.idToken);
    if (result.status === GoogleSignInStatus.LinkChallengeRequired) {
      return {
        status: result.status,
        challenge: result.challenge,
        email: result.email,
      };
    }
    return { status: result.status, ...toTokenResponse(result.tokens) };
  }

  /** Confirm a Google account-link challenge with the account password (Req 4.4). */
  @Post('google/link/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm Google account linking',
    description:
      'Completes linking a Google identity to an existing local account by confirming the account password within the 10-minute challenge window. Role and account data are preserved. An expired challenge or wrong password returns 401 and creates nothing.',
  })
  @ApiResponse({ status: 200, description: 'Linked and authenticated.', type: TokenPairResponse })
  @ApiUnauthorized()
  async googleLinkConfirm(@Body() dto: GoogleLinkConfirmDto): Promise<TokenResponse> {
    const pair = await this.google.confirmLink(dto.challenge, dto.password);
    return toTokenResponse(pair);
  }
}
