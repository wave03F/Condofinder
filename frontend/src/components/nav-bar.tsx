"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";

const PUBLIC_LINKS = [
  { href: "/search", label: "Search" },
  { href: "/map", label: "Map" },
  { href: "/search/radius", label: "Radius" },
  { href: "/search/nearest-transit", label: "Transit" },
  { href: "/system", label: "System" },
];

const USER_LINKS = [
  { href: "/favorites", label: "Favorites" },
  { href: "/comparisons", label: "Compare" },
  { href: "/account", label: "Account" },
];

const AGENT_LINKS = [{ href: "/agent/listings", label: "My listings" }];
const ADMIN_LINKS = [{ href: "/admin", label: "Admin" }];
const ACCOUNT_LINK = { href: "/account", label: "Account" };

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const { isAuthenticated, user, logout, loading } = useAuth();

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
    <header className="fixed inset-x-0 top-0 z-50 border-b border-black/10 bg-white/80 backdrop-blur-md">
      <nav className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-6">
        <Link href="/" className="shrink-0 text-sm uppercase tracking-[0.25em] text-black">
          Condo<span className="text-black/40">Finder</span>
        </Link>

        {/* Search moved up into the bar. Hidden on small screens to save room. */}
        <form onSubmit={submit} className="hidden min-w-0 flex-1 items-center gap-2 md:flex">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by project, area, or keyword…"
            aria-label="Search listings"
            className="w-full min-w-0 border-b border-black/15 bg-transparent py-1.5 text-sm text-black placeholder:text-black/30 focus:border-black focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-black px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-80"
          >
            Search
          </button>
        </form>

        <ul className="flex shrink-0 items-center gap-5">
          {links.map((link) => (
            <li key={link.href} className="hidden lg:block">
              <Link
                href={link.href}
                className={cn(
                  "text-[11px] uppercase tracking-[0.15em] transition-colors",
                  isActive(link.href) ? "text-black" : "text-black/40 hover:text-black",
                )}
              >
                {link.label}
              </Link>
            </li>
          ))}

          {/* Auth state */}
          <li className="flex items-center gap-4 border-l border-black/10 pl-5">
            {loading ? null : isAuthenticated ? (
              <>
                {user?.email ? (
                  <span
                    className="hidden max-w-[16ch] truncate text-[11px] text-black/50 xl:inline"
                    title={user.email}
                  >
                    {user.email}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-[11px] uppercase tracking-[0.15em] text-black/40 transition-colors hover:text-black"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className={cn(
                    "text-[11px] uppercase tracking-[0.15em] transition-colors",
                    pathname === "/login" ? "text-black" : "text-black/40 hover:text-black",
                  )}
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="rounded-full bg-black px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-80"
                >
                  Register
                </Link>
              </>
            )}
          </li>
        </ul>
      </nav>
    </header>
  );
}
