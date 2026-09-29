import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables, NodeEnv } from './env.validation';

/**
 * Typed access to validated configuration (Req 17.2, 17.3, 16.7, 19.6).
 * Wraps ConfigService so the rest of the app never reads process.env directly.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<EnvironmentVariables, true>) {}

  private get<K extends keyof EnvironmentVariables>(key: K): EnvironmentVariables[K] {
    return this.config.get(key, { infer: true });
  }

  get nodeEnv(): NodeEnv {
    return this.get('NODE_ENV');
  }

  get isProduction(): boolean {
    return this.nodeEnv === NodeEnv.Production;
  }

  get isLocalDevelopment(): boolean {
    return this.nodeEnv === NodeEnv.Development;
  }

  get port(): number {
    return this.get('PORT');
  }

  get databaseUrl(): string {
    return this.get('DATABASE_URL');
  }

  get bodyLimitBytes(): number {
    return this.get('BODY_LIMIT_BYTES');
  }

  /** Parsed CORS allowlist (Req 17.3, 19.6). Empty array = deny all cross-origin. */
  get corsOrigins(): string[] {
    return this.get('CORS_ORIGINS')
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0);
  }

  get jwt() {
    return {
      accessSecret: this.get('JWT_ACCESS_SECRET'),
      refreshSecret: this.get('JWT_REFRESH_SECRET'),
      accessTtl: this.get('JWT_ACCESS_TTL'),
      refreshTtl: this.get('JWT_REFRESH_TTL'),
    };
  }

  get googleOAuth() {
    return {
      clientId: this.get('GOOGLE_OAUTH_CLIENT_ID'),
      clientSecret: this.get('GOOGLE_OAUTH_CLIENT_SECRET'),
      callbackUrl: this.get('GOOGLE_OAUTH_CALLBACK_URL'),
    };
  }

  get r2() {
    return {
      accountId: this.get('R2_ACCOUNT_ID'),
      accessKeyId: this.get('R2_ACCESS_KEY_ID'),
      secretAccessKey: this.get('R2_SECRET_ACCESS_KEY'),
      bucket: this.get('R2_BUCKET'),
      endpoint: this.get('R2_ENDPOINT'),
      publicBaseUrl: this.get('R2_PUBLIC_BASE_URL'),
      storageLimitBytes: this.get('R2_STORAGE_LIMIT_BYTES'),
      // S3-compatible tuning (S3 / MinIO / R2).
      region: this.get('S3_REGION'),
      forcePathStyle: this.get('S3_FORCE_PATH_STYLE'),
    };
  }

  get rateLimits() {
    return {
      authPerMin: this.get('RATE_LIMIT_AUTH_PER_MIN'),
      searchPerMin: this.get('RATE_LIMIT_SEARCH_PER_MIN'),
      mutationPerMin: this.get('RATE_LIMIT_MUTATION_PER_MIN'),
      chatPerMin: this.get('RATE_LIMIT_CHAT_PER_MIN'),
    };
  }
}
