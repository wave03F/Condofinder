import type { TokenPair } from "./types";

/**
 * Client-side token storage (localStorage). Tokens are stored on the client and
 * sent as a Bearer access token; a 401 triggers a transparent refresh using the
 * stored refresh token (see api-client). SSR-safe: all access is guarded.
 */

const ACCESS_KEY = "cf.accessToken";
const REFRESH_KEY = "cf.refreshToken";
const ACCESS_EXP_KEY = "cf.accessTokenExpiresAt";
const REFRESH_EXP_KEY = "cf.refreshTokenExpiresAt";

const isBrowser = () => typeof window !== "undefined";

export function getAccessToken(): string | null {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(REFRESH_KEY);
}

export function getTokens(): TokenPair | null {
  if (!isBrowser()) return null;
  const accessToken = window.localStorage.getItem(ACCESS_KEY);
  const refreshToken = window.localStorage.getItem(REFRESH_KEY);
  const accessTokenExpiresAt = window.localStorage.getItem(ACCESS_EXP_KEY);
  const refreshTokenExpiresAt = window.localStorage.getItem(REFRESH_EXP_KEY);
  if (!accessToken || !refreshToken) return null;
  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: accessTokenExpiresAt ?? "",
    refreshTokenExpiresAt: refreshTokenExpiresAt ?? "",
  };
}

export function setTokens(tokens: TokenPair): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  window.localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  window.localStorage.setItem(ACCESS_EXP_KEY, tokens.accessTokenExpiresAt);
  window.localStorage.setItem(REFRESH_EXP_KEY, tokens.refreshTokenExpiresAt);
}

export function clearTokens(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  window.localStorage.removeItem(ACCESS_EXP_KEY);
  window.localStorage.removeItem(REFRESH_EXP_KEY);
}
