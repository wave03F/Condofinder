"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CrowdCanvas } from "@/components/ui/skiper39";
import { searchApi } from "@/lib/api";
import type { Listing, PaginatedResult } from "@/lib/types";
import { ListingResultCard } from "@/components/listing-card";
import { Button, Eyebrow, GhostButton, ListingCardSkeleton } from "@/components/ui/atoms";

export default function HomePage() {
  const router = useRouter();
  const [q, setQ] = useState("");

  // Only mount the crowd canvas on large viewports. Mobile gets a purpose-built
  // hero and never pays the GSAP/canvas cost.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  };

  // A small set of the most recently updated approved listings.
  const { data, isLoading } = useQuery<PaginatedResult<Listing>>({
    queryKey: ["home-recent-listings"],
    queryFn: ({ signal }) =>
      searchApi.listings({ sort: "updated_desc", pageSize: 6 }, signal),
    staleTime: 60 * 1000,
  });

  const recent = data?.items ?? [];

  return (
    <div className="flex flex-col">
      {/* ═══ DESKTOP hero (lg+): headline on clear space, crowd at the bottom ═══ */}
      <div className="hidden lg:block">
        <section className="relative h-[68vh] min-h-[440px] w-full overflow-hidden bg-background text-foreground">
          {/* Crowd canvas backdrop (21st.dev). Anchored to the bottom, decorative. */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {isDesktop ? (
              <CrowdCanvas
                src="https://cdn.21st.dev/assets/localized/abdb8990a7bef8c2f5af3e45f0a3c969c4b0603fba8be92e81347de4ea4e1ed7.png"
                rows={15}
                cols={7}
              />
            ) : null}
          </div>
          {/* Headline sits near the top, above the crowd. */}
          <div className="relative z-10 mx-auto max-w-3xl px-6 pt-20 text-center">
            <h1 className="text-5xl font-bold leading-tight tracking-tight text-foreground">
              Find the right condo,
              <br /> without the guesswork.
            </h1>
          </div>
        </section>

        {/* Search + CTAs on clear white space below the desktop hero. */}
        <section className="border-b border-border bg-background">
          <div className="mx-auto flex max-w-3xl flex-col items-center px-6 py-10 text-center">
            <p className="max-w-xl text-base text-muted-foreground">
              Deterministic search and a transparent, formula-based Value Score — no
              black-box AI. Filter by price, area, and amenities, or explore on the map.
            </p>
            <form onSubmit={submit} className="mt-6 flex w-full max-w-xl items-center gap-2">
              <label htmlFor="home-search-desktop" className="sr-only">
                Search listings
              </label>
              <input
                id="home-search-desktop"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by project, district, or keyword…"
                className="w-full min-w-0 rounded-full border border-border bg-background px-5 py-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
              <Button type="submit" className="shrink-0 px-6 py-3">
                Search
              </Button>
            </form>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Link href="/map">
                <GhostButton>Explore the map →</GhostButton>
              </Link>
              <Link href="/search">
                <GhostButton>Browse all listings</GhostButton>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* ═══ MOBILE hero (< lg): purpose-built, no crowd canvas ═══ */}
      <section className="border-b border-border bg-background lg:hidden">
        <div className="mx-auto flex max-w-md flex-col px-6 pb-10 pt-12 text-center">
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground">
            Find the right condo,
            <br /> without the guesswork.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Deterministic search and a transparent Value Score — no black-box AI.
          </p>

          {/* Full-width search */}
          <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
            <label htmlFor="home-search-mobile" className="sr-only">
              Search listings
            </label>
            <input
              id="home-search-mobile"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by project, district, or keyword…"
              className="w-full rounded-full border border-border bg-background px-5 py-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            <Button type="submit" className="w-full py-3">
              Search
            </Button>
          </form>

          {/* Stacked, thumb-friendly CTAs */}
          <div className="mt-3 flex flex-col gap-3">
            <Link href="/map" className="w-full">
              <GhostButton className="w-full">Explore the map →</GhostButton>
            </Link>
            <Link href="/search" className="w-full">
              <GhostButton className="w-full">Browse all listings</GhostButton>
            </Link>
          </div>
        </div>
      </section>

      {/* ── Recent listings ──────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-6xl px-6 py-14">
        <div className="flex items-end justify-between">
          <div>
            <Eyebrow>Recently updated</Eyebrow>
            <h2 className="mt-2 text-2xl font-medium tracking-tight text-foreground">
              Latest listings
            </h2>
          </div>
          <Link
            href="/search"
            className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            View all →
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => <ListingCardSkeleton key={i} />)
          ) : recent.length > 0 ? (
            recent.map((listing) => <ListingResultCard key={listing.id} listing={listing} />)
          ) : (
            <p className="col-span-full text-sm text-muted-foreground">
              No approved listings yet. Check back soon.
            </p>
          )}
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <span className="uppercase tracking-[0.25em] text-foreground">
            Condo<span className="text-muted-foreground">Finder</span>
          </span>
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/search" className="hover:text-foreground">
              Search
            </Link>
            <Link href="/map" className="hover:text-foreground">
              Map
            </Link>
            <Link href="/system" className="hover:text-foreground">
              System
            </Link>
          </nav>
          <span>Portfolio / demo — deterministic, no AI.</span>
        </div>
      </footer>
    </div>
  );
}
