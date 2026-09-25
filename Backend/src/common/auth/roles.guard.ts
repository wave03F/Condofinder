import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { AppError } from '../errors/app-error';
import { AuthenticatedUser } from '../../modules/auth/auth.types';
import { ROLES_KEY } from './roles.decorator';

/**
 * Role-based authorization (Req 5.4, 5.5). Runs after JwtAuthGuard. When a route
 * declares required roles via @Roles, the authenticated account must hold one of
 * them; otherwise 403. Missing authentication (no principal) yields 401 (Req 5.6).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No role restriction on this route.
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = req.user;
    if (!user) {
      throw AppError.unauthorized(); // Req 5.6
    }
    if (!requiredRoles.includes(user.role)) {
      throw AppError.forbidden(); // Req 5.5
    }
    return true;
  }
}
