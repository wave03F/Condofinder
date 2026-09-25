"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { Spinner } from "@/components/ui/atoms";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/accounts", label: "Accounts" },
  { href: "/admin/listings", label: "Moderation" },
];

/**
 * Admin console shell: a fixed sidebar + content area, distinct from the public
 * marketing layout. Guards access to role ADMIN and redirects everyone else.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, user, loading, logout } = useAuth();

  const isAdmin = isAuthenticated && user?.role === "ADMIN";

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) {
      router.replace("/login");
    } else if (user?.role && user.role !== "ADMIN") {
      router.replace("/");
    }
  }, [loading, isAuthenticated, user?.role, router]);

  if (loading || !isAdmin) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-7xl">
      {/* Sidebar */}
      <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 flex-col border-r border-black/10 px-4 py-8 sm:flex">
        <p className="px-2 text-[11px] uppercase tracking-[0.2em] text-black/40">Admin console</p>
        <nav className="mt-6 flex flex-col gap-1">
          {NAV.map((item) => {
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-2 py-2 text-sm transition-colors",
                  active
                    ? "bg-black text-white"
                    : "text-black/60 hover:bg-black/[0.04] hover:text-black",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-3 px-2">
          {user?.email ? (
            <p className="truncate text-[11px] text-black/40" title={user.email}>
              {user.email}
            </p>
          ) : null}
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
            className="text-[11px] uppercase tracking-[0.15em] text-black/40 hover:text-black"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile tab bar */}
      <div className="w-full">
        <div className="flex gap-2 overflow-x-auto border-b border-black/10 px-4 py-3 sm:hidden">
          {NAV.map((item) => {
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-xs",
                  active ? "bg-black text-white" : "border border-black/15 text-black/60",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
        <div className="px-6 py-8">{children}</div>
      </div>
    </div>
  );
}
