import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Observable } from 'rxjs';
import type { Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
export const API_VERSION_HEADER = 'x-api-version';
export const API_VERSION = 'v1';

/**
 * Attaches a stable requestId to each request and echoes it in the response
 * header. The requestId is used by the global exception filter and logs so a
 * client error can be correlated with server logs (Req 16.4, 17.10). Also sets
 * the X-API-Version response header so the API version is discoverable without
 * a version path segment (Req 1.6).
 */
@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // Only HTTP requests carry a requestId here; other transports are unaffected.
    if (context.getType() === 'http') {
      const req = context.switchToHttp().getRequest<Request & { requestId?: string }>();
      const res = context.switchToHttp().getResponse<Response>();

      const incoming = req.headers[REQUEST_ID_HEADER];
      const requestId =
        (typeof incoming === 'string' && incoming.trim().length > 0 ? incoming : undefined) ??
        randomUUID();

      req.requestId = requestId;
      res.setHeader(REQUEST_ID_HEADER, requestId);
      res.setHeader(API_VERSION_HEADER, API_VERSION); // Req 1.6
    }

    return next.handle();
  }
}
