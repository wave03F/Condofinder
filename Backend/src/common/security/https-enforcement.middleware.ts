import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { AppError } from '../errors/app-error';

/**
 * Enforces HTTPS/WSS outside local development (Req 17.1). Behind a TLS-
 * terminating proxy (Render), the original scheme is read from
 * `x-forwarded-proto`. Requests that are not secure are rejected. In local
 * development the check is skipped.
 */
@Injectable()
export class HttpsEnforcementMiddleware implements NestMiddleware {
  constructor(private readonly config: AppConfigService) {}

  use(req: Request, _res: Response, next: NextFunction): void {
    if (this.config.isLocalDevelopment) {
      next();
      return;
    }
    if (this.isSecure(req)) {
      next();
      return;
    }
    // Not secure outside local dev — reject (Req 17.1).
    throw AppError.forbidden('HTTPS is required');
  }

  private isSecure(req: Request): boolean {
    // Direct TLS or proxy-forwarded https.
    if (req.secure) return true;
    const proto = req.headers['x-forwarded-proto'];
    const value = Array.isArray(proto) ? proto[0] : proto;
    return typeof value === 'string' && value.split(',')[0].trim() === 'https';
  }
}
