import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponse } from './error-response.dto';

/** 400 — malformed JSON body. */
export const ApiBadRequest = () =>
  ApiResponse({ status: 400, description: 'Malformed JSON request body.', type: ErrorResponse });

/** 401 — missing/invalid/expired access token or invalid credentials. */
export const ApiUnauthorized = () =>
  ApiResponse({
    status: 401,
    description: 'Authentication required, or the access token is invalid/expired.',
    type: ErrorResponse,
  });

/** 403 — authenticated but lacking the required role/ownership. */
export const ApiForbidden = () =>
  ApiResponse({ status: 403, description: 'Insufficient role or ownership.', type: ErrorResponse });

/** 404 — resource not found or hidden from the caller. */
export const ApiNotFound = () =>
  ApiResponse({ status: 404, description: 'Resource not found.', type: ErrorResponse });

/** 409 — conflict (e.g. duplicate email, last-admin demotion). */
export const ApiConflict = () =>
  ApiResponse({
    status: 409,
    description: 'Conflict with the current resource state.',
    type: ErrorResponse,
  });

/** 422 — validation failed (field-level errors in `fieldErrors`). */
export const ApiUnprocessable = () =>
  ApiResponse({
    status: 422,
    description: 'Validation failed; see `fieldErrors` for field-level messages.',
    type: ErrorResponse,
  });

/** 429 — rate limit exceeded; includes a Retry-After header. */
export const ApiRateLimited = () =>
  ApiResponse({
    status: 429,
    description:
      'Rate limit exceeded. Retry after the number of seconds in the `Retry-After` header.',
    type: ErrorResponse,
  });

/**
 * Common validation + auth error set for authenticated endpoints. Compose with
 * endpoint-specific responses via @ApiXxx decorators.
 */
export const ApiAuthErrors = () => applyDecorators(ApiUnauthorized(), ApiForbidden());
