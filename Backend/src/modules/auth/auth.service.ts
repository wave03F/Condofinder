import { Injectable } from '@nestjs/common';
import { AccountStatus, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TokenPair } from './auth.types';
import { LoginThrottleService } from './login-throttle.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

export interface RegisterResult {
  id: string;
  email: string;
  role: Role;
}

/**
 * AuthService orchestrates the email/password authentication flows (Req 2, 3).
 * It coordinates PasswordService, TokenService, and LoginThrottleService and is
 * responsible for uniform error responses that avoid leaking account existence
 * (Req 2.6, 17.12).
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly throttle: LoginThrottleService,
  ) {}

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Registers a new Local_Account (Req 2.1). The role may be self-selected as
   * USER or AGENT only — ADMIN is never accepted here (privilege escalation
   * guard); defaults to USER. Enforces case-insensitive email uniqueness,
   * returning 409 on conflict (Req 2.2, 18.8).
   */
  async register(email: string, password: string, role?: Role): Promise<RegisterResult> {
    this.passwords.assertPolicy(password); // Req 2.3
    const emailLower = this.normalizeEmail(email);

    // Defense in depth: only USER or AGENT can be created via registration.
    // Anything else (including ADMIN) falls back to USER.
    const resolvedRole = role === Role.AGENT ? Role.AGENT : Role.USER;

    const existing = await this.prisma.account.findUnique({ where: { emailLower } });
    if (existing) {
      throw AppError.conflict('An account with this email already exists'); // Req 2.2
    }

    const passwordHash = await this.passwords.hash(password); // Req 2.4

    try {
      const account = await this.prisma.account.create({
        data: { email: email.trim(), emailLower, passwordHash, role: resolvedRole },
        select: { id: true, email: true, role: true },
      });
      return account;
    } catch {
      // Unique constraint race — treat as conflict (Req 2.2).
      throw AppError.conflict('An account with this email already exists');
    }
  }

  /**
   * Authenticates an email/password login (Req 2.5). Uses a uniform error for
   * unknown email vs wrong password (Req 2.6) and enforces lockout (Req 17.11,
   * 17.12) without revealing account existence.
   */
  async login(email: string, password: string, ip: string): Promise<TokenPair> {
    const emailLower = this.normalizeEmail(email);

    // Temporary lockout after too many failures (Req 17.11, 17.12).
    if (await this.throttle.isLockedOut(emailLower)) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const account = await this.prisma.account.findUnique({ where: { emailLower } });

    // Verify even when the account is missing/suspended to reduce timing signal,
    // then return the same generic error (Req 2.6).
    const passwordOk = await this.passwords.verify(account?.passwordHash, password);

    if (!account || account.status !== 'ACTIVE' || !passwordOk) {
      await this.throttle.record(emailLower, ip, false);
      throw AppError.unauthorized('Invalid email or password'); // Req 2.6
    }

    await this.throttle.record(emailLower, ip, true);
    await this.throttle.clearFailures(emailLower);

    return this.tokens.issueNewSession(account); // Req 2.5, 3.6
  }

  /** Refreshes a session with rotation + reuse detection (Req 3.1, 3.2). */
  async refresh(refreshToken: string): Promise<TokenPair> {
    return this.tokens.rotate(refreshToken);
  }

  /** Logs out by revoking the session's Token_Family (Req 2.7). */
  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revokeByRefreshToken(refreshToken);
  }

  /**
   * Changes an account's password and revokes all its Token_Families so the
   * change takes effect immediately (Req 3.5). Bumps tokenVersion to invalidate
   * outstanding access tokens.
   */
  async changePassword(
    accountId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    this.passwords.assertPolicy(newPassword); // Req 2.3

    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account) {
      throw AppError.notFound('Account not found');
    }

    const ok = await this.passwords.verify(account.passwordHash, currentPassword);
    if (!ok) {
      throw AppError.validation('Validation failed', {
        currentPassword: 'current password is incorrect',
      });
    }

    const newHash = await this.passwords.hash(newPassword);

    await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id: accountId },
        data: { passwordHash: newHash, tokenVersion: { increment: 1 } }, // Req 3.5
      }),
      this.prisma.refreshToken.updateMany({
        where: { accountId, status: { in: ['ACTIVE', 'ROTATED'] } },
        data: { status: 'REVOKED' },
      }),
    ]);
  }

  /**
   * Requests self-service account deletion (Req 14.x). Marks the account
   * DELETION_PENDING, bumps tokenVersion, and revokes all refresh-token families
   * so every session ends immediately. The retention job anonymizes PII after
   * the 30-day window (ACCOUNT_DELETION_DAYS). Idempotent: a repeat request on an
   * already-pending account is a no-op.
   */
  async requestAccountDeletion(accountId: string): Promise<void> {
    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account) {
      throw AppError.notFound('Account not found');
    }
    if (account.status === AccountStatus.DELETION_PENDING) {
      return; // already scheduled for deletion
    }

    await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id: accountId },
        data: { status: AccountStatus.DELETION_PENDING, tokenVersion: { increment: 1 } },
      }),
      this.prisma.refreshToken.updateMany({
        where: { accountId, status: { in: ['ACTIVE', 'ROTATED'] } },
        data: { status: 'REVOKED' },
      }),
    ]);
  }
}
