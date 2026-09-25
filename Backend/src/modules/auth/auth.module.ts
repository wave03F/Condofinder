import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleOAuthService } from './google/google-oauth.service';
import { GoogleTokenInfoVerifier } from './google/google-tokeninfo.verifier';
import { GOOGLE_TOKEN_VERIFIER } from './google/google.types';
import { LoginThrottleService } from './login-throttle.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

/**
 * Auth module: email/password auth, token lifecycle, and Google OAuth /
 * account linking (Req 2, 3, 4, 17.11-12). TokenService is exported so guards
 * (later task) can verify access tokens.
 */
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    PasswordService,
    TokenService,
    LoginThrottleService,
    AuthService,
    GoogleOAuthService,
    { provide: GOOGLE_TOKEN_VERIFIER, useClass: GoogleTokenInfoVerifier },
  ],
  exports: [TokenService, PasswordService, AuthService, GoogleOAuthService],
})
export class AuthModule {}
