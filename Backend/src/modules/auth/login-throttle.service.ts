import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes (Req 17.11)
const MAX_FAILURES = 10; // (Req 17.11)

/**
 * Tracks failed login attempts and enforces a temporary lockout (Req 17.11,
 * 17.12). After 10 failures within a 15-minute window an account is locked for
 * 15 minutes. Lockout is keyed by the case-insensitive email; callers must
 * return a generic message so account existence is never revealed (Req 17.12).
 *
 * Backed by the LoginAttempt table so the demo runs without Redis; the interface
 * can later be swapped for a faster store.
 */
@Injectable()
export class LoginThrottleService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns true if the account is currently locked out. Lockout applies when
   * there are >= MAX_FAILURES failures in the trailing window.
   */
  async isLockedOut(emailLower: string): Promise<boolean> {
    const since = new Date(Date.now() - WINDOW_MS);
    const failures = await this.prisma.loginAttempt.count({
      where: { emailLower, success: false, createdAt: { gte: since } },
    });
    return failures >= MAX_FAILURES;
  }

  /** Records a login attempt outcome for throttling (Req 17.11). */
  async record(emailLower: string, ip: string, success: boolean): Promise<void> {
    await this.prisma.loginAttempt.create({
      data: { emailLower, ip, success },
    });
  }

  /**
   * Clears the failure window after a successful authentication so the user is
   * not penalized by earlier failures.
   */
  async clearFailures(emailLower: string): Promise<void> {
    await this.prisma.loginAttempt.deleteMany({
      where: { emailLower, success: false },
    });
  }
}
