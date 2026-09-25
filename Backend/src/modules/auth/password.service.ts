import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AppError } from '../../common/errors/app-error';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Password hashing and policy enforcement (Req 2.3, 2.4).
 *
 * Uses argon2id — a memory-hard, salted, brute-force-resistant algorithm — and
 * stores only the resulting hash (which embeds the per-hash salt and params).
 */
@Injectable()
export class PasswordService {
  // argon2id defaults chosen to stay within the demo's free-tier CPU/memory
  // budget while remaining resistant to offline attacks.
  private readonly options: argon2.Options = {
    type: argon2.argon2id,
    memoryCost: 19456, // 19 MiB
    timeCost: 2,
    parallelism: 1,
  };

  /**
   * Validates the password against the length policy (Req 2.3). Throws a 422
   * validation error listing the `password` field on failure.
   */
  assertPolicy(password: string): void {
    if (
      typeof password !== 'string' ||
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH
    ) {
      throw AppError.validation('Validation failed', {
        password: `password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`,
      });
    }
  }

  /** Hashes a policy-compliant password with argon2id (Req 2.4). */
  async hash(password: string): Promise<string> {
    this.assertPolicy(password);
    return argon2.hash(password, this.options);
  }

  /**
   * Verifies a plaintext password against a stored hash. Returns false on
   * mismatch or malformed hash rather than throwing, so callers can return a
   * uniform "invalid credentials" response (Req 2.6).
   */
  async verify(hash: string | null | undefined, password: string): Promise<boolean> {
    if (!hash) {
      return false;
    }
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
}
