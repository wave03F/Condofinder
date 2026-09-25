"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import type { UserRole } from "@/lib/types";
import { Spinner } from "@/components/ui/atoms";

interface RouteGuardProps {
  children: ReactNode;
  /** Roles allowed to view the page. Omit to allow any authenticated user. */
  allowedRoles?: UserRole[];
  /** Where to send unauthenticated visitors. Defaults to /login. */
  loginPath?: string;
  /** Where to send authenticated-but-unauthorized visitors. Defaults to /. */
  deniedPath?: string;
}

/**
 * Client-side route guard. Requires authentication and, optionally, one of a
 * set of roles. Unauthenticated visitors go to `loginPath`; authenticated
 * visitors without an allowed role go to `deniedPath`. Renders a spinner while
 * auth state is resolving so protected content never flashes.
 */
export function RouteGuard({
  children,
  allowedRoles,
  loginPath = "/login",
  deniedPath = "/",
}: RouteGuardProps) {
  const router = useRouter();
  const { isAuthenticated, user, loading } = useAuth();

  const roleAllowed = !allowedRoles || (user?.role ? allowedRoles.includes(user.role) : false);
  const permitted = isAuthenticated && roleAllowed;

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) {
      router.replace(loginPath);
    } else if (!roleAllowed) {
      router.replace(deniedPath);
    }
  }, [loading, isAuthenticated, roleAllowed, router, loginPath, deniedPath]);

  if (loading || !permitted) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return <>{children}</>;
}
