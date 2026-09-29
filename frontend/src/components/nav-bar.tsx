"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { BrandLogo } from "@/components/brand-logo";

// Links carry a translation key instead of a hard-coded label.
const PUBLIC_LINKS = [
  { href: "/search", key: "nav.search" },
  { href: "/map", key: "nav.map" },
  { href: "/search/radius", key: "nav.radius" },
  { href: "/search/nearest-transit", key: "nav.transit" },
  { href: "/system", key: "nav.system" },
];

const USER_LINKS = [
  { href: "/favorites", key: "nav.favorites" },
  { href: "/comparisons", key: "nav.compare" },
  { href: "/account", key: "nav.account" },
];

const AGENT_LINKS = [{ href: "/agent/listings", key: "nav.myListings" }];
const ADMIN_LINKS = [{ href: "/admin", key: "nav.admin" }];
const ACCOUNT_LINK = { href: "/account", key: "nav.account" };

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const { isAuthenticated, user, logout, loading } = useAuth();
  const { t } = useLocale();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  };

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const isActive = (href: string) =>
    href === "/search"
      ? pathname === "/search"
      : pathname === href || pathname.startsWith(`${href}/`);

  // Build the link set for the current role.
  let links = PUBLIC_LINKS;
  if (isAuthenticated) {
    if (user?.role === "ADMIN") {
      links = [...PUBLIC_LINKS, ...ADMIN_LINKS, ACCOUNT_LINK];
    } else if (user?.role === "AGENT") {
      links = [...PUBLIC_LINKS, ...AGENT_LINKS, ACCOUNT_LINK];
    } else {
      links = [...PUBLIC_LINKS, ...USER_LINKS];
    }
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
      <nav className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-sm uppercase tracking-[0.25em] text-foreground"
        >
          <BrandLogo className="h-7 w-7 text-foreground" />
          <span className="hidden sm:inline">
            Condo<span className="text-muted-foreground">Finder</span>
          </span>
        </Link>

        {/* Search moved up into the bar. Hidden on small screens to save room. */}
        <form onSubmit={submit} className="hidden min-w-0 flex-1 items-center gap-2 md:flex">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("nav.searchPlaceholder")}
            aria-label={t("nav.search")}
            className="w-full min-w-0 border-b border-border bg-transparent py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-foreground px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-background transition-opacity hover:opacity-80"
          >
            {t("nav.search")}
          </button>
        </form>

        <ul className="flex shrink-0 items-center gap-5">
          {links.map((link) => (
            <li key={link.href} className="hidden lg:block">
              <Link
                href={link.href}
                className={cn(
                  "text-[11px] uppercase tracking-[0.15em] transition-colors",
                  isActive(link.href)
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(link.key)}
              </Link>
            </li>
          ))}

          {/* Auth state */}
          <li className="flex items-center gap-4 border-l border-border pl-5">
            {loading ? null : isAuthenticated ? (
              <>
                {user?.email ? (
                  <span
                    className="hidden max-w-[16ch] truncate text-[11px] text-muted-foreground xl:inline"
                    title={user.email}
                  >
                    {user.email}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("nav.logout")}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className={cn(
                    "text-[11px] uppercase tracking-[0.15em] transition-colors",
                    pathname === "/login"
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t("nav.signIn")}
                </Link>
                <Link
                  href="/register"
                  className="rounded-full bg-foreground px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-background transition-opacity hover:opacity-80"
                >
                  {t("nav.register")}
                </Link>
              </>
            )}
          </li>
        </ul>
      </nav>
    </header>
  );
}
