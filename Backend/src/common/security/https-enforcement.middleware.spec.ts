import { AppConfigService } from '../config/app-config.service';
import { AppError } from '../errors/app-error';
import { HttpsEnforcementMiddleware } from './https-enforcement.middleware';

function middleware(isLocal: boolean): HttpsEnforcementMiddleware {
  const config = { isLocalDevelopment: isLocal } as unknown as AppConfigService;
  return new HttpsEnforcementMiddleware(config);
}

type Req = {
  secure?: boolean;
  headers: Record<string, string | string[] | undefined>;
};

describe('HttpsEnforcementMiddleware (Req 17.1)', () => {
  it('skips the check in local development', () => {
    const next = jest.fn();
    middleware(true).use({ secure: false, headers: {} } as never, {} as never, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('allows secure requests outside local dev (req.secure)', () => {
    const next = jest.fn();
    middleware(false).use({ secure: true, headers: {} } as never, {} as never, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('allows proxy-forwarded https outside local dev (x-forwarded-proto)', () => {
    const next = jest.fn();
    const req: Req = { secure: false, headers: { 'x-forwarded-proto': 'https' } };
    middleware(false).use(req as never, {} as never, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects non-secure requests outside local dev with 403', () => {
    const next = jest.fn();
    const req: Req = { secure: false, headers: { 'x-forwarded-proto': 'http' } };
    expect(() => middleware(false).use(req as never, {} as never, next)).toThrow(AppError);
    try {
      middleware(false).use(req as never, {} as never, next);
    } catch (e) {
      expect((e as AppError).getStatus()).toBe(403);
    }
  });
});
