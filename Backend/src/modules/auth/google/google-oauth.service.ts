import { Inject, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { TokenPair } from '../auth.types';
import { PasswordService } from '../password.service';
import { TokenService } from '../token.service';
import {
  GOOGLE_TOKEN_VERIFIER,
  GoogleProfile,
  GoogleSignInStatus,
  GoogleTokenVerifier,
} from './google.types';

const LINK_CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes (Req 4.4)
const GOOGLE_PROVIDER = 'google';

/** Discriminated result of a Google sign-in attempt. */
export type GoogleSignInResult =
  | { status: GoogleSignInStatus.Authenticated; tokens: TokenPair }
  | { status: GoogleSignInStatus.LinkChallengeRequired; challenge: string; email: string };

/**
 * Google OAuth sign-in and account linking (Req 4).
 *
 * Flows:
 * - Verified email, no matching account  -> create role `user` + LinkedIdentity,
 *   sign in (Req 4.1).
 * - Missing / unverified email            -> reject 401 (Req 4.2).
 * - Google subject already linked         -> sign in, role unchanged (Req 4.6).
 * - Verified email matches a Local_Account without a link -> issue a 10-minute
 *   password-confirmation challenge (Req 4.3, 4.4); wrong/expired -> reject
 *   without creating anything (Req 4.5).
 * - One Google identity per account (Req 4.7); unlink keeps >= 1 sign-in method
 *   (Req 4.8).
 */
@Injectable()
export class GoogleOAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly passwords: PasswordService,
    @Inject(GOOGLE_TOKEN_VERIFIER) private readonly verifier: GoogleTokenVerifier,
  ) {}

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /** Verifies the Google credential, enforcing verified-email policy (Req 4.2). */
  private async verifyProfile(credential: string): Promise<GoogleProfile> {
    const profile = await this.verifier.verify(credential);
    if (!profile.email || !profile.emailVerified) {
      throw AppError.unauthorized('Google account email is missing or unverified'); // Req 4.2
    }
    return profile;
  }

  /**
   * Processes a Google OAuth sign-in.
   */
  async signIn(credential: string): Promise<GoogleSignInResult> {
    const profile = await this.verifyProfile(credential);
    const emailLower = this.normalizeEmail(profile.email as string);

    // 1. Already-linked Google identity -> sign in, role unchanged (Req 4.6).
    const linked = await this.prisma.linkedIdentity.findUnique({
      where: { provider_providerId: { provider: GOOGLE_PROVIDER, providerId: profile.providerId } },
    });
    if (linked) {
      const account = await this.prisma.account.findUnique({ where: { id: linked.accountId } });
      if (!account || account.status !== 'ACTIVE') {
        throw AppError.unauthorized('Account is not available');
      }
      const tokens = await this.tokens.issueNewSession(account);
      return { status: GoogleSignInStatus.Authenticated, tokens };
    }

    // 2. Email matches an existing account (which has no Google link yet).
    const existing = await this.prisma.account.findUnique({ where: { emailLower } });
    if (existing) {
      // Require password confirmation before linking to prevent takeover (Req 4.3).
      const challenge = await this.createLinkChallenge(
        existing.id,
        profile.providerId,
        profile.email as string,
      );
      return {
        status: GoogleSignInStatus.LinkChallengeRequired,
        challenge,
        email: profile.email as string,
      };
    }

    // 3. New verified email -> create account + linked identity (Req 4.1).
    const account = await this.prisma.account.create({
      data: {
        email: (profile.email as string).trim(),
        emailLower,
        passwordHash: null, // OAuth-only account
        role: Role.USER,
        linkedIdentities: {
          create: { provider: GOOGLE_PROVIDER, providerId: profile.providerId },
        },
      },
    });
    const tokens = await this.tokens.issueNewSession(account);
    return { status: GoogleSignInStatus.Authenticated, tokens };
  }

  /** Creates a hashed, time-limited link challenge and returns the opaque token (Req 4.3, 4.4). */
  private async createLinkChallenge(
    accountId: string,
    providerId: string,
    email: string,
  ): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.linkChallenge.create({
      data: {
        challengeHash: this.hash(token),
        accountId,
        provider: GOOGLE_PROVIDER,
        providerId,
        email,
        expiresAt: new Date(Date.now() + LINK_CHALLENGE_TTL_MS),
      },
    });
    return token;
  }

  /**
   * Confirms a link challenge with the account password, creating the
   * LinkedIdentity while preserving role and account data (Req 4.4). An expired
   * challenge or wrong password cancels the request without creating anything
   * (Req 4.5).
   */
  async confirmLink(challengeToken: string, password: string): Promise<TokenPair> {
    const challenge = await this.prisma.linkChallenge.findUnique({
      where: { challengeHash: this.hash(challengeToken) },
    });

    const invalid = () => AppError.unauthorized('Link challenge is invalid or has expired');

    if (!challenge || challenge.consumedAt || challenge.expiresAt.getTime() <= Date.now()) {
      throw invalid(); // Req 4.5 (expired / already used)
    }

    const account = await this.prisma.account.findUnique({ where: { id: challenge.accountId } });
    if (!account || account.status !== 'ACTIVE') {
      throw invalid();
    }

    const passwordOk = await this.passwords.verify(account.passwordHash, password);
    if (!passwordOk) {
      throw invalid(); // Req 4.5 (wrong password) — do not create anything
    }

    // Enforce one Google identity per account (Req 4.7).
    const already = await this.prisma.linkedIdentity.findUnique({
      where: { accountId_provider: { accountId: account.id, provider: GOOGLE_PROVIDER } },
    });
    if (already) {
      throw AppError.conflict('This account already has a linked Google identity');
    }

    // Create the link and consume the challenge atomically (Req 4.4).
    await this.prisma.$transaction([
      this.prisma.linkedIdentity.create({
        data: {
          accountId: account.id,
          provider: GOOGLE_PROVIDER,
          providerId: challenge.providerId,
        },
      }),
      this.prisma.linkChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      }),
    ]);

    // Role and account data are preserved; issue a session (Req 4.4, 4.6).
    return this.tokens.issueNewSession(account);
  }

  /**
   * Unlinks the Google identity from an account, but only if at least one other
   * sign-in method remains (a password) (Req 4.8).
   */
  async unlink(accountId: string): Promise<void> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      include: { linkedIdentities: true },
    });
    if (!account) {
      throw AppError.notFound('Account not found');
    }

    const googleLink = account.linkedIdentities.find((i) => i.provider === GOOGLE_PROVIDER);
    if (!googleLink) {
      throw AppError.notFound('No linked Google identity to remove');
    }

    // Must keep at least one sign-in method (Req 4.8).
    const otherIdentities = account.linkedIdentities.filter((i) => i.provider !== GOOGLE_PROVIDER);
    const hasPassword = !!account.passwordHash;
    if (!hasPassword && otherIdentities.length === 0) {
      throw AppError.conflict(
        'Cannot unlink the only sign-in method; set a password before unlinking',
      );
    }

    await this.prisma.linkedIdentity.delete({ where: { id: googleLink.id } });
  }
}
