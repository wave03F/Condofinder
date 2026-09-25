import { AppError } from '../../common/errors/app-error';
import { ErrorCode } from '../../common/errors/error-code.enum';
import { PasswordService, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password.service';

describe('PasswordService', () => {
  let service: PasswordService;

  beforeEach(() => {
    service = new PasswordService();
  });

  describe('assertPolicy (Req 2.3)', () => {
    it('accepts a password within 12..128 characters', () => {
      expect(() => service.assertPolicy('a'.repeat(PASSWORD_MIN_LENGTH))).not.toThrow();
      expect(() => service.assertPolicy('a'.repeat(PASSWORD_MAX_LENGTH))).not.toThrow();
    });

    it('rejects a password shorter than 12 characters', () => {
      expect(() => service.assertPolicy('short')).toThrow(AppError);
      try {
        service.assertPolicy('short');
      } catch (e) {
        expect((e as AppError).code).toBe(ErrorCode.VALIDATION_FAILED);
        expect((e as AppError).fieldErrors.password).toBeDefined();
      }
    });

    it('rejects a password longer than 128 characters', () => {
      expect(() => service.assertPolicy('a'.repeat(PASSWORD_MAX_LENGTH + 1))).toThrow(AppError);
    });
  });

  describe('hash + verify (Req 2.4)', () => {
    it('hashes to an argon2id string and verifies the correct password', async () => {
      const password = 'correct horse battery staple';
      const hash = await service.hash(password);
      expect(hash.startsWith('$argon2id$')).toBe(true);
      await expect(service.verify(hash, password)).resolves.toBe(true);
    });

    it('produces different hashes for the same password (salted)', async () => {
      const password = 'correct horse battery staple';
      const h1 = await service.hash(password);
      const h2 = await service.hash(password);
      expect(h1).not.toBe(h2);
    });

    it('fails verification for a wrong password', async () => {
      const hash = await service.hash('correct horse battery staple');
      await expect(service.verify(hash, 'wrong password here')).resolves.toBe(false);
    });

    it('returns false for a null/empty stored hash without throwing', async () => {
      await expect(service.verify(null, 'anything at all!!')).resolves.toBe(false);
      await expect(service.verify('', 'anything at all!!')).resolves.toBe(false);
    });

    it('rejects hashing a policy-violating password', async () => {
      await expect(service.hash('tooshort')).rejects.toThrow(AppError);
    });
  });
});
