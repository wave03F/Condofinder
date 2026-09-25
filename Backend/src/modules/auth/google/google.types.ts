/**
 * A Google identity as returned by Google after OAuth. `emailVerified` reflects
 * Google's own verification state (Req 4.1, 4.2).
 */
export interface GoogleProfile {
  providerId: string; // Google subject id ("sub")
  email: string | null;
  emailVerified: boolean;
}

/**
 * Verifies a Google OAuth credential (authorization code or id_token) and
 * returns the profile. Abstracted behind an interface so the HTTP/Google SDK
 * dependency can be swapped or mocked in tests.
 */
export interface GoogleTokenVerifier {
  verify(credential: string): Promise<GoogleProfile>;
}

export const GOOGLE_TOKEN_VERIFIER = Symbol('GOOGLE_TOKEN_VERIFIER');

/** Outcomes of processing a Google sign-in (Req 4). */
export enum GoogleSignInStatus {
  /** Signed in (new account created or existing linked identity). */
  Authenticated = 'authenticated',
  /** Email matches an existing Local_Account; password confirmation required. */
  LinkChallengeRequired = 'link_challenge_required',
}
