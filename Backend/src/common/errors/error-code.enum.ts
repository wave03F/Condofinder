/**
 * Canonical error code catalog (Req 16.4). Every error response carries a stable
 * `code` from this enum so clients can react programmatically. Messages are
 * human-readable and safe to expose; they never contain secrets, SQL, or stack
 * traces (Req 17.10).
 */
export enum ErrorCode {
  // Validation / request shape (Req 16)
  VALIDATION_FAILED = 'VALIDATION_FAILED',
  MALFORMED_JSON = 'MALFORMED_JSON',
  PAYLOAD_TOO_LARGE = 'PAYLOAD_TOO_LARGE',

  // Auth / authorization (Req 5, 17)
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  TOKEN_INVALID = 'TOKEN_INVALID',
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',

  // Resource state
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  UNPROCESSABLE_ENTITY = 'UNPROCESSABLE_ENTITY',

  // Rate limiting (Req 17.8)
  RATE_LIMITED = 'RATE_LIMITED',

  // Quota (Req 19.9)
  STORAGE_QUOTA_EXCEEDED = 'STORAGE_QUOTA_EXCEEDED',

  // Scope (Req 20.3, 20.4)
  OUT_OF_SCOPE = 'OUT_OF_SCOPE',

  // Fallback
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}
