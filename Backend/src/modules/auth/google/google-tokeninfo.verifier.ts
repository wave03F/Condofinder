import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '../../../common/errors/app-error';
import { AppConfigService } from '../../../common/config/app-config.service';
import { GoogleProfile, GoogleTokenVerifier } from './google.types';

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
}

/**
 * Verifies a Google id_token via Google's tokeninfo endpoint and validates the
 * audience against the configured client id. Network-dependent; abstracted
 * behind GoogleTokenVerifier so tests can inject a stub (Req 4.1, 4.2).
 */
@Injectable()
export class GoogleTokenInfoVerifier implements GoogleTokenVerifier {
  private readonly logger = new Logger(GoogleTokenInfoVerifier.name);
  private readonly endpoint = 'https://oauth2.googleapis.com/tokeninfo';

  constructor(private readonly config: AppConfigService) {}

  async verify(idToken: string): Promise<GoogleProfile> {
    let info: GoogleTokenInfo;
    try {
      const res = await fetch(`${this.endpoint}?id_token=${encodeURIComponent(idToken)}`);
      if (!res.ok) {
        throw new Error(`tokeninfo responded ${res.status}`);
      }
      info = (await res.json()) as GoogleTokenInfo;
    } catch (err) {
      this.logger.warn(`Google token verification failed: ${(err as Error).message}`);
      throw AppError.unauthorized('Could not verify Google credential');
    }

    // Validate audience matches our client id when configured.
    const expectedAud = this.config.googleOAuth.clientId;
    if (expectedAud && info.aud !== expectedAud) {
      throw AppError.unauthorized('Google credential audience mismatch');
    }

    if (!info.sub) {
      throw AppError.unauthorized('Google credential is missing a subject');
    }

    const emailVerified = info.email_verified === true || info.email_verified === 'true';
    return {
      providerId: info.sub,
      email: info.email ?? null,
      emailVerified,
    };
  }
}
