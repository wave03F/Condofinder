import type { ApiErrorBody, TokenPair } from "./types";
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from "./auth-storage";

/**
 * The frontend always calls same-origin `/api/*`; Next.js rewrites proxy to the
 * backend (see next.config.mjs). This avoids CORS entirely.
 */
const API_BASE = "/api";

/** Error thrown for non-2xx responses, carrying the canonical backend body. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string>;
  readonly requestId?: string;
  /** Seconds to wait before retrying, parsed from the Retry-After header (429). */
  readonly retryAfter?: number;

  constructor(status: number, body: Partial<ApiErrorBody>, retryAfter?: number) {
    super(body.message ?? `Request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code ?? "UNKNOWN";
    this.fieldErrors = body.fieldErrors;
    this.requestId = body.requestId;
    this.retryAfter = retryAfter;
  }

  /** True for rate-limit responses. */
  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

/**
 * Human-friendly message for a rate-limit (429) error, incorporating the
 * Retry-After hint when present.
 */
export function rateLimitMessage(err: ApiError): string {
  if (err.retryAfter && err.retryAfter > 0) {
    const secs = err.retryAfter;
    const when = secs >= 60 ? `${Math.ceil(secs / 60)} minute(s)` : `${secs} second(s)`;
    return `Too many requests. Please try again in ${when}.`;
  }
  return "Too many requests. Please wait a moment and try again.";
}

/** Parse a Retry-After header (delta-seconds or HTTP-date) into seconds. */
function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const asNumber = Number(header);
  if (!Number.isNaN(asNumber)) return Math.max(0, Math.round(asNumber));
  const date = new Date(header).getTime();
  if (!Number.isNaN(date)) return Math.max(0, Math.round((date - Date.now()) / 1000));
  return undefined;
}

/** Serialize a query object into a URLSearchParams string (arrays -> comma-joined). */
export function toQueryString(params: object | undefined): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      sp.set(key, value.join(","));
    } else {
      sp.set(key, String(value));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

interface RequestOptions {
  method?: string;
  query?: object;
  body?: unknown;
  signal?: AbortSignal;
  /**
   * Attach the stored access token and enable transparent refresh on 401.
   * Use for authenticated endpoints (e.g. image read URLs, user routes).
   */
  auth?: boolean;
  /** Explicit bearer token override (takes precedence over stored token). */
  token?: string | null;
  /** Internal: prevents infinite refresh recursion. */
  _isRetry?: boolean;
}

/**
 * A single in-flight refresh shared across concurrent 401s ("a single
 * transparent refresh shared across concurrent requests"). While a refresh is
 * running, other 401s await the same promise instead of each hitting /refresh.
 */
let refreshInFlight: Promise<TokenPair | null> | null = null;

/** Optional hook so the AuthProvider can react when a refresh fails (logout). */
let onAuthCleared: (() => void) | null = null;
export function setAuthClearedHandler(fn: (() => void) | null): void {
  onAuthCleared = fn;
}

/** Perform the token rotation via POST /auth/refresh (no auth header needed). */
async function doRefresh(): Promise<TokenPair | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const pair = (await res.json()) as TokenPair;
    setTokens(pair);
    return pair;
  } catch {
    return null;
  }
}

/** Shared single-flight wrapper around doRefresh(). */
export function refreshTokens(): Promise<TokenPair | null> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/** Typed fetch wrapper: builds the URL, parses JSON, and normalizes errors. */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", query, body, signal, auth, token, _isRetry } = options;
  const url = `${API_BASE}${path}${toQueryString(query)}`;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const bearer = token ?? (auth ? getAccessToken() : null);
  if (bearer) headers["Authorization"] = `Bearer ${bearer}`;

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  // Transparent refresh: on a 401 for an authenticated request, refresh once
  // (shared) and retry the original request a single time.
  if (res.status === 401 && auth && !token && !_isRetry) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      return apiFetch<T>(path, { ...options, _isRetry: true });
    }
    clearTokens();
    onAuthCleared?.();
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const parsed = text ? safeJsonParse(text) : undefined;

  if (!res.ok) {
    const retryAfter = res.status === 429 ? parseRetryAfter(res.headers.get("Retry-After")) : undefined;
    throw new ApiError(res.status, (parsed as Partial<ApiErrorBody>) ?? {}, retryAfter);
  }
  return parsed as T;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
