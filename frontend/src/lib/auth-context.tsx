"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authApi } from "./api";
import { refreshTokens, setAuthClearedHandler } from "./api-client";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "./auth-storage";
import type {
  AuthUser,
  GoogleSignInResponse,
  LoginRequest,
  RegisterRequest,
  TokenPair,
  UserRole,
} from "./types";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** True until the initial token check completes (avoids UI flash). */
  loading: boolean;
  login: (body: LoginRequest) => Promise<void>;
  register: (body: RegisterRequest) => Promise<void>;
  /** Returns the raw response so the UI can drive the link-challenge flow. */
  googleSignIn: (idToken: string) => Promise<GoogleSignInResponse>;
  googleLinkConfirm: (challenge: string, password: string) => Promise<void>;
  /** Force a token refresh and re-read the user (e.g. after a role change). */
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Best-effort decode of a JWT access token's payload (no verification). */
function decodeUserFromToken(token: string | null): AuthUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
    ) as Record<string, unknown>;
    const role = (payload.role as string | undefined)?.toUpperCase() as UserRole | undefined;
    return {
      id: (payload.sub as string) ?? (payload.id as string) ?? undefined,
      email: (payload.email as string) ?? undefined,
      role,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const applyTokens = useCallback((pair: TokenPair) => {
    setTokens(pair);
    setUser(decodeUserFromToken(pair.accessToken));
  }, []);

  // On mount, hydrate from any stored access token.
  useEffect(() => {
    setUser(decodeUserFromToken(getAccessToken()));
    setLoading(false);
  }, []);

  // When a transparent refresh fails, the client clears tokens; reflect that.
  useEffect(() => {
    setAuthClearedHandler(() => setUser(null));
    return () => setAuthClearedHandler(null);
  }, []);

  const login = useCallback(
    async (body: LoginRequest) => {
      const pair = await authApi.login(body);
      applyTokens(pair);
    },
    [applyTokens],
  );

  const register = useCallback(
    async (body: RegisterRequest) => {
      // Register creates the account; then log in to obtain tokens.
      await authApi.register(body);
      const pair = await authApi.login({ email: body.email, password: body.password });
      applyTokens(pair);
    },
    [applyTokens],
  );

  const googleSignIn = useCallback(
    async (idToken: string): Promise<GoogleSignInResponse> => {
      const result = await authApi.google({ idToken });
      if (result.status === "authenticated") {
        applyTokens(result);
      }
      return result;
    },
    [applyTokens],
  );

  const googleLinkConfirm = useCallback(
    async (challenge: string, password: string) => {
      const pair = await authApi.googleLinkConfirm({ challenge, password });
      applyTokens(pair);
    },
    [applyTokens],
  );

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Logout is best-effort; clear locally regardless.
      }
    }
    clearTokens();
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    const pair = await refreshTokens();
    if (pair) {
      setUser(decodeUserFromToken(pair.accessToken));
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: !!user,
      loading,
      login,
      register,
      googleSignIn,
      googleLinkConfirm,
      refreshSession,
      logout,
    }),
    [user, loading, login, register, googleSignIn, googleLinkConfirm, refreshSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
