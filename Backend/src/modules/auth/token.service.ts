import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Account, TokenStatus } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessTokenPayload, AuthenticatedUser, TokenPair } from './auth.types';

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (Req 2.5)
const MAX_FAMILIES_PER_ACCOUNT = 5; // (Req 3.6)

/**
 * TokenService owns the access/refresh token lifecycle (Req 2.5, 3).
 *
 * - Access tokens are short-lived JWTs (15m) carrying the account's tokenVersion
 *   so revocation takes effect immediately (Req 3.3, 3.5).
 * - Refresh tokens are opaque random strings; only their SHA-256 hash is stored
 *   (Req 3.4). They belong to a Token_Family and rotate on each use (Req 3.1).
 * - Reuse of a rotated/revoked refresh token revokes the whole family (Req 3.2).
 * - An account keeps at most 5 concurrent active families (Req 3.6).
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private signAccessToken(account: Pick<Account, 'id' | 'role' | 'tokenVersion'>): string {
    const payload: AccessTokenPayload = {
      sub: account.id,
      role: account.role,
      tv: account.tokenVersion,
    };
    return this.jwt.sign(payload, {
      secret: this.config.jwt.accessSecret,
      expiresIn: this.config.jwt.accessTtl,
    });
  }

  private accessTokenExpiry(): Date {
    // Mirror of JWT_ACCESS_TTL for the response body; JWT itself is authoritative.
    return new Date(Date.now() + 15 * 60 * 1000);
  }

  /**
   * Issues a brand-new token pair for a fresh login, starting a new
   * Token_Family and enforcing the concurrent-family cap (Req 3.6).
   */
  async issueNewSession(
    account: Pick<Account, 'id' | 'role' | 'tokenVersion'>,
  ): Promise<TokenPair> {
    await this.enforceFamilyLimit(account.id);
    const familyId = randomUUID();
    return this.issuePair(account, familyId, null);
  }

  /**
   * Issues a token pair within an existing family (used during rotation).
   */
  private async issuePair(
    account: Pick<Account, 'id' | 'role' | 'tokenVersion'>,
    familyId: string,
    prevId: string | null,
  ): Promise<TokenPair> {
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshTokenExpiresAt = new Date(Date.now() + REFRESH_TTL_MS);

    await this.prisma.refreshToken.create({
      data: {
        accountId: account.id,
        familyId,
        tokenHash: this.hashToken(refreshToken),
        status: TokenStatus.ACTIVE,
        prevId,
        expiresAt: refreshTokenExpiresAt,
      },
    });

    const accessToken = this.signAccessToken(account);
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: this.accessTokenExpiry(),
      refreshTokenExpiresAt,
    };
  }

  /**
   * Rotates a refresh token (Req 3.1) with reuse detection (Req 3.2).
   *
   * @throws AppError 401 when the token is unknown, expired, or already
   *   rotated/revoked (in which case the whole family is revoked).
   */
  async rotate(refreshToken: string): Promise<TokenPair> {
    const tokenHash = this.hashToken(refreshToken);
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!record) {
      // Unknown token — cannot map to a family, reject.
      throw AppError.unauthorized('Invalid refresh token');
    }

    // Reuse of a rotated/revoked token: revoke the entire family (Req 3.2).
    if (record.status !== TokenStatus.ACTIVE) {
      await this.revokeFamily(record.familyId);
      throw AppError.unauthorized('Invalid refresh token');
    }

    // Expired active token: revoke it, reject.
    if (record.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { status: TokenStatus.REVOKED },
      });
      throw AppError.unauthorized('Invalid refresh token');
    }

    const account = await this.prisma.account.findUnique({ where: { id: record.accountId } });
    if (!account || account.status !== 'ACTIVE') {
      await this.revokeFamily(record.familyId);
      throw AppError.unauthorized('Invalid refresh token');
    }

    // Mark the presented token as rotated, then issue the next in the family.
    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { status: TokenStatus.ROTATED },
    });

    return this.issuePair(account, record.familyId, record.id);
  }

  /** Revokes every token in a family (logout / reuse detection) (Req 2.7, 3.2). */
  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, status: { in: [TokenStatus.ACTIVE, TokenStatus.ROTATED] } },
      data: { status: TokenStatus.REVOKED },
    });
  }

  /** Revokes the family that a specific refresh token belongs to (logout) (Req 2.7). */
  async revokeByRefreshToken(refreshToken: string): Promise<void> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashToken(refreshToken) },
    });
    if (record) {
      await this.revokeFamily(record.familyId);
    }
  }

  /** Revokes all families for an account (password change / suspend) (Req 3.5). */
  async revokeAllForAccount(accountId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { accountId, status: { in: [TokenStatus.ACTIVE, TokenStatus.ROTATED] } },
      data: { status: TokenStatus.REVOKED },
    });
  }

  /**
   * Enforces the max concurrent families per account (Req 3.6). When the cap is
   * reached, the oldest family is revoked to make room for the new session.
   */
  private async enforceFamilyLimit(accountId: string): Promise<void> {
    const activeFamilies = await this.prisma.refreshToken.findMany({
      where: { accountId, status: TokenStatus.ACTIVE },
      distinct: ['familyId'],
      orderBy: { createdAt: 'asc' },
      select: { familyId: true, createdAt: true },
    });

    if (activeFamilies.length >= MAX_FAMILIES_PER_ACCOUNT) {
      const toRevoke = activeFamilies.slice(
        0,
        activeFamilies.length - MAX_FAMILIES_PER_ACCOUNT + 1,
      );
      for (const family of toRevoke) {
        await this.revokeFamily(family.familyId);
      }
    }
  }

  /**
   * Verifies an access token and returns the principal, rejecting expired,
   * malformed, or revoked tokens with 401 (Req 3.3). Revocation is enforced by
   * comparing the token's tokenVersion against the account's current value
   * (Req 3.5).
   */
  async verifyAccessToken(token: string): Promise<AuthenticatedUser> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.jwt.accessSecret,
      });
    } catch {
      throw AppError.unauthorized('Invalid or expired token');
    }

    const account = await this.prisma.account.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, status: true, tokenVersion: true },
    });

    if (!account || account.status !== 'ACTIVE' || account.tokenVersion !== payload.tv) {
      // Account gone, suspended, or token version bumped => revoked (Req 3.5).
      throw AppError.unauthorized('Invalid or expired token');
    }

    return { id: account.id, role: account.role };
  }
}
