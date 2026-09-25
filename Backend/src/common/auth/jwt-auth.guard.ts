import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppError } from '../errors/app-error';
import { AuthenticatedUser } from '../../modules/auth/auth.types';
import { TokenService } from '../../modules/auth/token.service';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Global authentication guard (Req 5.6). Verifies the Bearer access token and
 * attaches the principal to the request. Routes annotated with @Public are
 * skipped. Missing/invalid/expired/revoked tokens yield 401 (Req 3.3, 5.6).
 *
 * Only applies to HTTP requests; WebSocket authentication is handled separately.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractBearer(req);
    if (!token) {
      throw AppError.unauthorized(); // Req 5.6
    }

    // Throws AppError 401 on invalid/expired/revoked (Req 3.3).
    req.user = await this.tokens.verifyAccessToken(token);
    return true;
  }

  private extractBearer(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string') {
      return null;
    }
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value) {
      return null;
    }
    return value.trim();
  }
}
