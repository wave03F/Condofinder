import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { AppError } from '../errors/app-error';
import { RolesGuard } from './roles.guard';

/** Builds a minimal HTTP ExecutionContext with an optional attached user. */
function makeContext(user: { id: string; role: Role } | undefined): ExecutionContext {
  const req = { user };
  return {
    getType: () => 'http',
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard (Req 5.4, 5.5, 5.6)', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('allows the route when no roles are required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(makeContext({ id: '1', role: Role.USER }))).toBe(true);
  });

  it('allows when the user has a required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.ADMIN]);
    expect(guard.canActivate(makeContext({ id: '1', role: Role.ADMIN }))).toBe(true);
  });

  it('throws 403 when the user lacks the required role (Req 5.5)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.ADMIN]);
    try {
      guard.canActivate(makeContext({ id: '1', role: Role.USER }));
      fail('expected forbidden');
    } catch (e) {
      expect((e as AppError).getStatus()).toBe(403);
    }
  });

  it('throws 401 when there is no authenticated user (Req 5.6)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.USER]);
    try {
      guard.canActivate(makeContext(undefined));
      fail('expected unauthorized');
    } catch (e) {
      expect((e as AppError).getStatus()).toBe(401);
    }
  });
});
