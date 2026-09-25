import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route as public so the global JwtAuthGuard skips authentication
 * (Req 5.6 — only protected resources require auth). Apply to endpoints such as
 * registration, login, public search, and system info.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
