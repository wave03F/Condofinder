import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import { AppError, ErrorResponseBody, FieldErrors } from '../errors/app-error';
import { ErrorCode } from '../errors/error-code.enum';

/**
 * Global exception filter that serializes every error into the canonical error
 * body { code, message, fieldErrors, requestId, timestamp } (Req 16.4).
 *
 * - AppError -> its code/status/fieldErrors/headers.
 * - ValidationPipe errors (BadRequest with message array) -> 422 VALIDATION_FAILED
 *   with per-field errors (Req 16.1, 16.2).
 * - Malformed JSON (body-parser SyntaxError) -> 400 MALFORMED_JSON (Req 16.3).
 * - Payload too large -> 413 PAYLOAD_TOO_LARGE (Req 16.7).
 * - Unknown errors -> 500 INTERNAL_ERROR with requestId only; never leaks stack
 *   traces, SQL, secrets, or credentials (Req 17.10).
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const res = ctx.getResponse<Response>();

    const requestId = req?.requestId ?? randomUUID();
    const timestamp = new Date().toISOString();

    const mapped = this.mapException(exception);

    // Attach any extra headers (e.g. Retry-After for 429) (Req 17.8).
    for (const [key, value] of Object.entries(mapped.headers)) {
      res.setHeader(key, value);
    }

    if (mapped.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      // Log full detail server-side only; response stays generic (Req 17.10).
      this.logger.error(
        `[${requestId}] ${mapped.code} ${req?.method} ${req?.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ErrorResponseBody = {
      code: mapped.code,
      message: mapped.message,
      fieldErrors: mapped.fieldErrors,
      requestId,
      timestamp,
    };

    res.status(mapped.status).json(body);
  }

  private mapException(exception: unknown): {
    status: number;
    code: ErrorCode;
    message: string;
    fieldErrors: FieldErrors;
    headers: Record<string, string>;
  } {
    // 1. Our own domain errors.
    if (exception instanceof AppError) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        fieldErrors: exception.fieldErrors,
        headers: exception.headers,
      };
    }

    // 2. Malformed JSON from body-parser (Req 16.3).
    if (this.isBodyParseError(exception)) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.MALFORMED_JSON,
        message: 'Request body is not valid JSON',
        fieldErrors: {},
        headers: {},
      };
    }

    // 3. Payload too large (Req 16.7).
    if (this.isPayloadTooLarge(exception)) {
      return {
        status: HttpStatus.PAYLOAD_TOO_LARGE,
        code: ErrorCode.PAYLOAD_TOO_LARGE,
        message: 'Request body exceeds the maximum allowed size',
        fieldErrors: {},
        headers: {},
      };
    }

    // 4. NestJS HttpException (includes ValidationPipe errors).
    if (exception instanceof HttpException) {
      return this.mapHttpException(exception);
    }

    // 5. Unknown -> internal error, no detail leaked (Req 17.10).
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected error occurred',
      fieldErrors: {},
      headers: {},
    };
  }

  private mapHttpException(exception: HttpException): {
    status: number;
    code: ErrorCode;
    message: string;
    fieldErrors: FieldErrors;
    headers: Record<string, string>;
  } {
    const status = exception.getStatus();
    const response = exception.getResponse();

    // Malformed JSON: Nest's Express adapter re-throws the body-parser
    // SyntaxError as a 400 BadRequestException whose message is a string
    // referencing JSON parsing (Req 16.3).
    if (status === HttpStatus.BAD_REQUEST && this.isJsonParseMessage(response, exception.message)) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.MALFORMED_JSON,
        message: 'Request body is not valid JSON',
        fieldErrors: {},
        headers: {},
      };
    }

    // ValidationPipe produces { message: string[] , error, statusCode } at 400.
    if (status === HttpStatus.BAD_REQUEST && this.isValidationErrorResponse(response)) {
      const messages = (response as { message: string[] }).message;
      const fieldErrors = this.extractFieldErrors(messages);
      return {
        status: HttpStatus.UNPROCESSABLE_ENTITY, // normalize validation to 422 (Req 16.2)
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Validation failed',
        fieldErrors,
        headers: {},
      };
    }

    const message =
      typeof response === 'string'
        ? response
        : ((response as { message?: string | string[] }).message ?? exception.message);

    return {
      status,
      code: this.codeForStatus(status),
      message: Array.isArray(message) ? message.join('; ') : message,
      fieldErrors: {},
      headers: {},
    };
  }

  private codeForStatus(status: number): ErrorCode {
    switch (status) {
      case HttpStatus.UNAUTHORIZED:
        return ErrorCode.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ErrorCode.CONFLICT;
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return ErrorCode.UNPROCESSABLE_ENTITY;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ErrorCode.RATE_LIMITED;
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return ErrorCode.PAYLOAD_TOO_LARGE;
      case 507: // Insufficient Storage (not in Nest's HttpStatus enum)
        return ErrorCode.STORAGE_QUOTA_EXCEEDED;
      default:
        return status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.UNPROCESSABLE_ENTITY;
    }
  }

  private isValidationErrorResponse(response: unknown): boolean {
    return (
      typeof response === 'object' &&
      response !== null &&
      Array.isArray((response as { message?: unknown }).message)
    );
  }

  /**
   * Converts class-validator messages into a field->message map. class-validator
   * messages conventionally start with the property name (e.g. "email must be an
   * email"), so we key on the first token.
   */
  private extractFieldErrors(messages: string[]): FieldErrors {
    const fieldErrors: FieldErrors = {};
    for (const msg of messages) {
      const field = msg.split(' ')[0] ?? '_';
      // Keep the first message per field for a stable, concise response.
      if (!fieldErrors[field]) {
        fieldErrors[field] = msg;
      }
    }
    return fieldErrors;
  }

  private isBodyParseError(exception: unknown): boolean {
    // Raw body-parser error (when it reaches the filter unwrapped): `type` is
    // 'entity.parse.failed'.
    if (typeof exception !== 'object' || exception === null) {
      return false;
    }
    const err = exception as { type?: string };
    return err.type === 'entity.parse.failed';
  }

  /**
   * Detects a JSON parse failure that Nest's Express adapter has re-thrown as a
   * 400 BadRequestException with a string message (Req 16.3).
   */
  private isJsonParseMessage(response: unknown, message: string): boolean {
    const responseMessage =
      typeof response === 'object' && response !== null
        ? (response as { message?: unknown }).message
        : response;
    // Only a plain string message qualifies; validation errors use an array.
    const text = typeof responseMessage === 'string' ? responseMessage : message;
    return typeof text === 'string' && /JSON/i.test(text);
  }

  private isPayloadTooLarge(exception: unknown): boolean {
    if (typeof exception !== 'object' || exception === null) {
      return false;
    }
    const err = exception as { type?: string; status?: number; statusCode?: number };
    // Raw body-parser 'entity.too.large' or a wrapped 413.
    return (
      err.type === 'entity.too.large' ||
      err.status === HttpStatus.PAYLOAD_TOO_LARGE ||
      err.statusCode === HttpStatus.PAYLOAD_TOO_LARGE
    );
  }
}
