"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, user, logout, loading } = useAuth();
  const { t, locale, toggleLocale } = useLocale();

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    setMobileOpen(false);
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
          className="shrink-0 text-sm uppercase tracking-[0.25em] text-foreground"
        >
          Condo<span className="text-muted-foreground">Finder</span>
        </Link>

        {/* Search moved up into the bar. Hidden on small screens to save room. */}
        <form onSubmit={submit} className="hidden min-w-0 flex-1 items-center gap-2 md:flex">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("nav.searchPlaceholder")}
            aria-label={t("nav.search")}
            className="w-full min-w-0 border-b border-border bg-transparent py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={`Switch language (current: ${locale === "en" ? "English" : "ไทย"})`}
              className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {locale === "en" ? "TH" : "EN"}
            </button>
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

          {/* Hamburger — visible below lg where the inline links are hidden. */}
          <li className="lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile drawer (< lg). Reuses the same role-based link set. */}
      {mobileOpen ? (
        <div className="lg:hidden">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 top-14 z-40 bg-background/60 backdrop-blur-sm"
          />
          <div
            id="mobile-nav-drawer"
            className="fixed inset-x-0 top-14 z-50 max-h-[calc(100vh-3.5rem)] overflow-y-auto border-b border-border bg-background px-6 py-5"
          >
            {/* Search (also hidden in the bar on small screens). */}
            <form onSubmit={submit} className="flex items-center gap-2 md:hidden">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("nav.searchPlaceholder")}
                aria-label={t("nav.search")}
                className="w-full min-w-0 border-b border-border bg-transparent py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
              <button
                type="submit"
                className="shrink-0 rounded-full bg-foreground px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-background transition-opacity hover:opacity-80"
              >
                {t("nav.search")}
              </button>
            </form>

            <ul className="mt-4 flex flex-col gap-1">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "block rounded-md px-2 py-2 text-sm uppercase tracking-[0.15em] transition-colors",
                      isActive(link.href)
                        ? "bg-foreground/5 text-foreground"
                        : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    {t(link.key)}
                  </Link>
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t border-border pt-4">
              <button
                type="button"
                onClick={toggleLocale}
                className="mb-4 text-[11px] uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:text-foreground"
              >
                {locale === "en" ? "ภาษาไทย (TH)" : "English (EN)"}
              </button>
              {loading ? null : isAuthenticated ? (
                <div className="flex flex-col gap-3">
                  {user?.email ? (
                    <span className="truncate text-xs text-muted-foreground" title={user.email}>
                      {user.email}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="self-start text-[11px] uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {t("nav.logout")}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {t("nav.signIn")}
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full bg-foreground px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-background transition-opacity hover:opacity-80"
                  >
                    {t("nav.register")}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
