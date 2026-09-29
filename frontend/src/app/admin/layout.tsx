"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Users, ClipboardCheck, ExternalLink, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/accounts", label: "Accounts", icon: Users },
  { href: "/admin/listings", label: "Moderation", icon: ClipboardCheck },
];

/**
 * Admin console shell — a dark dashboard theme, intentionally distinct from the
 * light public/user site. Scoped to /admin/* only, so any link out to the user
 * site (e.g. "View site") returns to the normal light theme. Guards role ADMIN.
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
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <span
          className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-sky-400"
          role="status"
          aria-label="Loading"
        />
      </div>
    );
  }

  return (
    // Fixed dark shell covering the full viewport, overlaying the light site nav.
    <div className="fixed inset-0 z-50 flex bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/10 bg-slate-900/80 px-4 py-6 backdrop-blur sm:flex">
        <div className="flex items-center gap-2 px-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-bold text-white">
            C
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Condo Finder</p>
            <p className="text-[10px] uppercase tracking-[0.2em] text-sky-400">Admin console</p>
          </div>
        </div>

        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active
                    ? "bg-gradient-to-r from-sky-500/20 to-indigo-500/10 text-white ring-1 ring-sky-400/30"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-4 border-t border-white/10 px-1 pt-4">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View site
          </Link>
          {user?.email ? (
            <p className="truncate px-2 text-[11px] text-slate-500" title={user.email}>
              {user.email}
            </p>
          ) : null}
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
            className="flex items-center gap-2 px-2 text-[11px] uppercase tracking-[0.15em] text-slate-500 transition-colors hover:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-white/10 bg-slate-900/60 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-2 sm:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-xs font-bold text-white">
              C
            </span>
            <span className="text-sm font-semibold">Admin</span>
          </div>
          <div className="hidden sm:block">
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">
              Admin console
            </p>
          </div>
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-sky-400/50 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View site
          </Link>
        </header>

        {/* Mobile nav */}
        <div className="flex gap-2 overflow-x-auto border-b border-white/10 bg-slate-900/40 px-4 py-2 sm:hidden">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors",
                  active
                    ? "bg-sky-500/20 text-white ring-1 ring-sky-400/30"
                    : "text-slate-400",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>

        {/* Scrollable content */}
        <main className="flex-1 overflow-y-auto px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
