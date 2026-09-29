import { plainToInstance } from 'class-transformer';
import { Type, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  validateSync,
} from 'class-validator';

/**
 * Environment validation schema (Req 17.2, 19.1, 19.6).
 * Secrets and service credentials are read from environment configuration only.
 */
export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  @IsOptional()
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  PORT = 3000;

  // ── Database ──
  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  // ── JWT (Req 2, 3) ──
  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  JWT_REFRESH_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_ACCESS_TTL = '15m';

  @IsString()
  @IsOptional()
  JWT_REFRESH_TTL = '30d';

  // ── CORS (Req 17.3, 19.6) ──
  @IsString()
  @IsOptional()
  CORS_ORIGINS = '';

  // ── Request limits (Req 16.7) ──
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  BODY_LIMIT_BYTES = 1048576;

  // ── Google OAuth (Req 4) ──
  @IsString()
  @IsOptional()
  GOOGLE_OAUTH_CLIENT_ID = '';

  @IsString()
  @IsOptional()
  GOOGLE_OAUTH_CLIENT_SECRET = '';

  @IsString()
  @IsOptional()
  GOOGLE_OAUTH_CALLBACK_URL = '';

  // ── Cloudflare R2 (Req 10) ──
  @IsString()
  @IsOptional()
  R2_ACCOUNT_ID = '';

  @IsString()
  @IsOptional()
  R2_ACCESS_KEY_ID = '';

  @IsString()
  @IsOptional()
  R2_SECRET_ACCESS_KEY = '';

  @IsString()
  @IsOptional()
  R2_BUCKET = 'condo-finder';

  @IsString()
  @IsOptional()
  R2_ENDPOINT = '';

  @IsString()
  @IsOptional()
  R2_PUBLIC_BASE_URL = '';

  // ── S3-compatible storage tuning (S3 / MinIO / R2) ──
  // Region used by the S3 client. R2 uses 'auto' (default, backward-compatible);
  // AWS S3 needs a real region (e.g. ap-southeast-1); MinIO commonly uses us-east-1.
  @IsString()
  @IsOptional()
  S3_REGION = 'auto';

  // Path-style addressing (endpoint/bucket/key). Required by MinIO; leave false
  // for R2/S3 which use virtual-hosted style. Default false = R2 behavior.
  // Env values are strings, so parse explicitly ("true"/"1" -> true).
  @Transform(({ value }) =>
    typeof value === 'boolean' ? value : ['true', '1', 'yes'].includes(String(value).toLowerCase()),
  )
  @IsBoolean()
  @IsOptional()
  S3_FORCE_PATH_STYLE = false;

  // ── Quota (Req 10.8, 19.8-9) ──
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  R2_STORAGE_LIMIT_BYTES = 1073741824;

  // ── Rate limits (Req 17.5-7, 13.14) ──
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_AUTH_PER_MIN = 10;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_SEARCH_PER_MIN = 60;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_MUTATION_PER_MIN = 30;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_CHAT_PER_MIN = 30;
}

/**
 * Validates process environment at bootstrap. Fails fast on invalid config.
 */
export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
    whitelist: false,
  });

  if (errors.length > 0) {
    const details = errors
      .map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return validated;
}
