"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Users, ClipboardCheck, ExternalLink, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";

const NAV = [
  { href: "/admin", key: "admin.navDashboard", icon: LayoutDashboard },
  { href: "/admin/accounts", key: "admin.navAccounts", icon: Users },
  { href: "/admin/listings", key: "admin.navModeration", icon: ClipboardCheck },
];

/**
 * Admin console shell — a clean light dashboard theme (AdminCN-style): white
 * surfaces, a light gray sidebar, subtle borders. Scoped to /admin/* only.
 * Guards role ADMIN.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, user, loading, logout } = useAuth();
  const { t } = useLocale();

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
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <span
          className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900"
          role="status"
          aria-label="Loading"
        />
      </div>
    );
  }

  return (
    // Fixed light shell covering the viewport, overlaying the public nav.
    <div className="fixed inset-0 z-50 flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6 sm:flex">
        <div className="flex items-center gap-2 px-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
            C
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-slate-900">{t("admin.consoleTitle")}</p>
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{t("admin.consoleSubtitle")}</p>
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
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon className="h-4 w-4" />
                {t(item.key)}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-4 border-t border-slate-200 px-1 pt-4">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t("admin.viewSite")}
          </Link>
          {user?.email ? (
            <p className="truncate px-2 text-[11px] text-slate-400" title={user.email}>
              {user.email}
            </p>
          ) : null}
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
            className="flex items-center gap-2 px-2 text-[11px] uppercase tracking-[0.15em] text-slate-400 transition-colors hover:text-rose-500"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("admin.signOut")}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
          <div className="flex items-center gap-2 sm:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              C
            </span>
            <span className="text-sm font-semibold">Admin</span>
          </div>
          <div className="hidden sm:block">
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">{t("admin.consoleSubtitle")}</p>
          </div>
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t("admin.viewSite")}
          </Link>
        </header>

        {/* Mobile nav */}
        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 sm:hidden">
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
                  active ? "bg-slate-900 text-white" : "text-slate-500",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {t(item.key)}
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
