import { Role } from '@prisma/client';

/**
 * Access token JWT payload (Req 2.5, 3.3). `tv` is the account's tokenVersion at
 * issue time; on refresh/validation a mismatch means the token was revoked
 * (Req 3.5).
 */
export interface AccessTokenPayload {
  sub: string; // account id
  role: Role;
  tv: number; // tokenVersion snapshot
  iat?: number;
  exp?: number;
}

/** The authenticated principal attached to a request after JWT validation. */
export interface AuthenticatedUser {
  id: string;
  role: Role;
}

/** Result of issuing a token pair (Req 2.5, 3.1). */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
}
