import { AppError } from '../errors/app-error';
import { ErrorCode } from '../errors/error-code.enum';
import {
  DEFAULT_PAGE_SIZE_CONFIG,
  TotalKind,
  buildPage,
  decodeCursor,
  encodeCursor,
  resolvePageSize,
} from './cursor';

describe('cursor pagination helper', () => {
  describe('resolvePageSize', () => {
    it('returns the default when unspecified (Req 7.9)', () => {
      expect(resolvePageSize(undefined, DEFAULT_PAGE_SIZE_CONFIG)).toBe(20);
    });

    it('clamps to the max page size (Req 7.9)', () => {
      expect(resolvePageSize(500, DEFAULT_PAGE_SIZE_CONFIG)).toBe(100);
    });

    it('accepts a valid value within range', () => {
      expect(resolvePageSize(50, DEFAULT_PAGE_SIZE_CONFIG)).toBe(50);
    });

    it('rejects non-positive or non-integer sizes with a 422', () => {
      expect(() => resolvePageSize(0, DEFAULT_PAGE_SIZE_CONFIG)).toThrow(AppError);
      try {
        resolvePageSize(-1, DEFAULT_PAGE_SIZE_CONFIG);
      } catch (e) {
        expect((e as AppError).code).toBe(ErrorCode.VALIDATION_FAILED);
      }
    });
  });

  describe('encode/decode', () => {
    it('round-trips a payload', () => {
      const payload = { updatedAt: '2026-09-23T00:00:00.000Z', id: 'abc123' };
      const cursor = encodeCursor(payload);
      expect(typeof cursor).toBe('string');
      expect(decodeCursor(cursor)).toEqual(payload);
    });

    it('produces an opaque (non-plaintext) cursor', () => {
      const cursor = encodeCursor({ id: 'secret-looking-id' });
      expect(cursor).not.toContain('secret-looking-id');
    });

    it('rejects a malformed cursor with a 422', () => {
      expect(() => decodeCursor('!!!not-base64-json!!!')).toThrow(AppError);
      try {
        decodeCursor('not-valid');
      } catch (e) {
        expect((e as AppError).code).toBe(ErrorCode.VALIDATION_FAILED);
      }
    });
  });

  describe('buildPage', () => {
    const toCursor = (item: { id: string }) => ({ id: item.id });

    it('returns no nextCursor when there is no extra row', () => {
      const rows = [{ id: 'a' }, { id: 'b' }];
      const page = buildPage(rows, 2, 2, TotalKind.Exact, toCursor);
      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).toBeNull();
      expect(page.totalKind).toBe(TotalKind.Exact);
    });

    it('trims the extra row and emits a nextCursor when more rows exist', () => {
      // pageSize 2, fetched 3 (pageSize + 1) => hasNext
      const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      const page = buildPage(rows, 2, 10, TotalKind.Approximate, toCursor);
      expect(page.items).toEqual([{ id: 'a' }, { id: 'b' }]);
      expect(page.nextCursor).not.toBeNull();
      expect(decodeCursor(page.nextCursor as string)).toEqual({ id: 'b' });
      expect(page.total).toBe(10);
      expect(page.totalKind).toBe(TotalKind.Approximate);
    });

    it('handles an empty result set', () => {
      const page = buildPage([], 20, 0, TotalKind.Exact, toCursor);
      expect(page.items).toEqual([]);
      expect(page.nextCursor).toBeNull();
    });
  });
});
