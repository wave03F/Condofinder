import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-code.enum';

/** Per-field validation errors, keyed by field name (Req 16.4). */
export type FieldErrors = Record<string, string>;

/** The canonical error response body returned to clients (Req 16.4). */
export interface ErrorResponseBody {
  code: ErrorCode;
  message: string;
  fieldErrors: FieldErrors;
  requestId: string;
  timestamp: string;
}

interface AppErrorOptions {
  fieldErrors?: FieldErrors;
  /** Extra headers to attach to the response, e.g. Retry-After (Req 17.8). */
  headers?: Record<string, string>;
}

/**
 * Domain error carrying a stable ErrorCode and HTTP status. The global exception
 * filter serializes this into the canonical error body. Use the static helpers
 * for common cases so status/code stay consistent across the app.
 */
export class AppError extends HttpException {
  readonly code: ErrorCode;
  readonly fieldErrors: FieldErrors;
  readonly headers: Record<string, string>;

  constructor(code: ErrorCode, status: HttpStatus, message: string, options: AppErrorOptions = {}) {
    super(message, status);
    this.code = code;
    this.fieldErrors = options.fieldErrors ?? {};
    this.headers = options.headers ?? {};
  }

  static validation(message: string, fieldErrors: FieldErrors = {}): AppError {
    return new AppError(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, message, {
      fieldErrors,
    });
  }

  static unprocessable(message: string, fieldErrors: FieldErrors = {}): AppError {
    return new AppError(ErrorCode.UNPROCESSABLE_ENTITY, HttpStatus.UNPROCESSABLE_ENTITY, message, {
      fieldErrors,
    });
  }

  static unauthorized(message = 'Authentication required'): AppError {
    return new AppError(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, message);
  }

  static forbidden(message = 'You do not have permission to perform this action'): AppError {
    return new AppError(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, message);
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, message);
  }

  static conflict(message: string): AppError {
    return new AppError(ErrorCode.CONFLICT, HttpStatus.CONFLICT, message);
  }

  static rateLimited(retryAfterSeconds: number, message = 'Too many requests'): AppError {
    return new AppError(ErrorCode.RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS, message, {
      headers: { 'Retry-After': String(retryAfterSeconds) },
    });
  }

  static storageQuotaExceeded(message = 'Storage quota exceeded'): AppError {
    // HTTP 507 Insufficient Storage (not in Nest's HttpStatus enum) (Req 19.9).
    return new AppError(ErrorCode.STORAGE_QUOTA_EXCEEDED, 507 as HttpStatus, message);
  }

  static outOfScope(message: string): AppError {
    // 400: the request asks for a capability outside this version's scope.
    return new AppError(ErrorCode.OUT_OF_SCOPE, HttpStatus.BAD_REQUEST, message);
  }
}
