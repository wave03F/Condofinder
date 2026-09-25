import { AppError } from '../errors/app-error';

/**
 * Shared cursor pagination utilities (Req 7.9, 11.4, 13.9, 15.8).
 *
 * A cursor is an opaque, base64url-encoded JSON payload describing the position
 * of the last item in the previous page (sort key + tiebreaker id). Clients must
 * treat it as opaque and only echo it back.
 */

/** Default page sizes differ per feature; callers pass the applicable limits. */
export interface PageSizeConfig {
  defaultPageSize: number;
  maxPageSize: number;
}

/** Common defaults for list endpoints (Req 7.9, 11.4, 15.8). */
export const DEFAULT_PAGE_SIZE_CONFIG: PageSizeConfig = {
  defaultPageSize: 20,
  maxPageSize: 100,
};

/** Chat history uses a larger default page (Req 13.9). */
export const CHAT_PAGE_SIZE_CONFIG: PageSizeConfig = {
  defaultPageSize: 50,
  maxPageSize: 100,
};

/** Whether the reported total is exact or an estimate (Req 7.10). */
export enum TotalKind {
  Exact = 'exact',
  Approximate = 'approximate',
}

export interface PaginatedResult<T> {
  items: T[];
  pageSize: number;
  nextCursor: string | null;
  total: number;
  totalKind: TotalKind;
}

/**
 * Resolves the effective page size, clamping to [1, maxPageSize] and falling
 * back to the default when unspecified (Req 7.9).
 */
export function resolvePageSize(requested: number | undefined, config: PageSizeConfig): number {
  if (requested === undefined) {
    return config.defaultPageSize;
  }
  if (!Number.isInteger(requested) || requested < 1) {
    throw AppError.validation('Validation failed', {
      pageSize: 'pageSize must be a positive integer',
    });
  }
  return Math.min(requested, config.maxPageSize);
}

/**
 * Encodes a cursor payload into an opaque base64url string. The payload shape is
 * caller-defined (e.g. { updatedAt, id } or { distance, id }).
 */
export function encodeCursor(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  return Buffer.from(json, 'utf8').toString('base64url');
}

/**
 * Decodes an opaque cursor back into its payload. Throws a 422 validation error
 * on malformed input so a bad cursor never reaches the query layer.
 */
export function decodeCursor<T extends Record<string, unknown>>(cursor: string): T {
  try {
    const json = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(json) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('cursor payload is not an object');
    }
    return parsed as T;
  } catch {
    throw AppError.validation('Validation failed', { cursor: 'cursor is invalid' });
  }
}

/**
 * Builds a PaginatedResult from a fetched slice. Callers should fetch one extra
 * row (pageSize + 1) to determine whether a next page exists, then pass the raw
 * rows here along with a function to derive the cursor payload from the last item.
 */
export function buildPage<T>(
  rows: T[],
  pageSize: number,
  total: number,
  totalKind: TotalKind,
  toCursorPayload: (item: T) => Record<string, unknown>,
): PaginatedResult<T> {
  const hasNext = rows.length > pageSize;
  const items = hasNext ? rows.slice(0, pageSize) : rows;
  const nextCursor =
    hasNext && items.length > 0 ? encodeCursor(toCursorPayload(items[items.length - 1])) : null;

  return { items, pageSize, nextCursor, total, totalKind };
}
