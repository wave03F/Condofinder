import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AuthenticatedUser } from '../../modules/auth/auth.types';

/**
 * Injects the authenticated principal attached by JwtAuthGuard (Req 5.2, 5.3).
 * Optionally selects a single property, e.g. @CurrentUser('id').
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = req.user;
    if (!user) {
      return undefined;
    }
    return data ? user[data] : user;
  },
);
