import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Restricts a route to the given roles (Req 5.4). Enforced by RolesGuard, which
 * responds 403 when the authenticated account lacks a required role (Req 5.5).
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
