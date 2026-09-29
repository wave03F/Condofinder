"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { searchApi } from "@/lib/api";
import type { SearchListingsQuery, SearchSort } from "@/lib/types";
import { ListingResultCard } from "@/components/listing-card";
import { Button, Eyebrow, FieldLabel, GhostButton, ListingCardSkeleton, Notice, Select, Spinner, TextInput } from "@/components/ui/atoms";
import { formatNumber } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";

const SORT_OPTIONS: { value: SearchSort; key: string }[] = [
  { value: "updated_desc", key: "sort.updated_desc" },
  { value: "price_asc", key: "sort.price_asc" },
  { value: "price_desc", key: "sort.price_desc" },
  { value: "price_per_sqm_asc", key: "sort.price_per_sqm_asc" },
  { value: "price_per_sqm_desc", key: "sort.price_per_sqm_desc" },
];

const COMMON_AMENITIES = ["pool", "gym", "parking", "security", "garden", "pet_friendly"];

/** Parse the current URL search params into a typed query object. */
function useQueryFromParams(): SearchListingsQuery {
  const params = useSearchParams();
  return useMemo(() => {
    const num = (key: string) => {
      const v = params.get(key);
      return v != null && v !== "" ? Number(v) : undefined;
    };
    const amenities = params.get("amenities");
    return {
      q: params.get("q") ?? undefined,
      priceMin: num("priceMin"),
      priceMax: num("priceMax"),
      propertyType: params.get("propertyType") ?? undefined,
      areaMin: num("areaMin"),
      areaMax: num("areaMax"),
      bedrooms: num("bedrooms"),
      bathrooms: num("bathrooms"),
      amenities: amenities ? amenities.split(",").filter(Boolean) : undefined,
      amenityMode: (params.get("amenityMode") as "all" | "any" | null) ?? undefined,
      sort: (params.get("sort") as SearchSort | null) ?? undefined,
    };
  }, [params]);
}

function SearchInner() {
  const router = useRouter();
  const query = useQueryFromParams();
  const { t } = useLocale();

  // Local editable copy of the filters (form state).
  const [form, setForm] = useState<SearchListingsQuery>(query);
  useEffect(() => setForm(query), [query]);

  const {
    data,
    error,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ["search", query],
    queryFn: ({ pageParam, signal }) =>
      searchApi.listings({ ...query, cursor: pageParam, pageSize: 24 }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  // Infinite scroll sentinel.
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
        void fetchNextPage();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const applyFilters = useCallback(() => {
    const sp = new URLSearchParams();
    const set = (key: string, value: unknown) => {
      if (value === undefined || value === null || value === "") return;
      if (Array.isArray(value)) {
        if (value.length) sp.set(key, value.join(","));
      } else {
        sp.set(key, String(value));
      }
    };
    set("q", form.q);
    set("priceMin", form.priceMin);
    set("priceMax", form.priceMax);
    set("propertyType", form.propertyType);
    set("areaMin", form.areaMin);
    set("areaMax", form.areaMax);
    set("bedrooms", form.bedrooms);
    set("bathrooms", form.bathrooms);
    set("amenities", form.amenities);
    set("amenityMode", form.amenityMode);
    set("sort", form.sort);
    router.push(`/search?${sp.toString()}`);
  }, [form, router]);

  const reset = useCallback(() => router.push("/search"), [router]);

  const update = <K extends keyof SearchListingsQuery>(key: K, value: SearchListingsQuery[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toNum = (v: string) => (v === "" ? undefined : Number(v));

  const toggleAmenity = (code: string) => {
    setForm((f) => {
      const current = f.amenities ?? [];
      return {
        ...f,
        amenities: current.includes(code)
          ? current.filter((c) => c !== code)
          : [...current, code],
      };
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{t("search.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-foreground">{t("search.title")}</h1>
      </header>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[260px_1fr]">
        {/* Filters */}
        <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          <div>
            <FieldLabel htmlFor="q">{t("search.keyword")}</FieldLabel>
            <TextInput
              id="q"
              value={form.q ?? ""}
              onChange={(e) => update("q", e.target.value || undefined)}
              placeholder="Project, area…"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="priceMin">{t("search.priceMin")}</FieldLabel>
              <TextInput
                id="priceMin"
                type="number"
                inputMode="numeric"
                value={form.priceMin ?? ""}
                onChange={(e) => update("priceMin", toNum(e.target.value))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="priceMax">{t("search.priceMax")}</FieldLabel>
              <TextInput
                id="priceMax"
                type="number"
                inputMode="numeric"
                value={form.priceMax ?? ""}
                onChange={(e) => update("priceMax", toNum(e.target.value))}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="propertyType">{t("search.propertyType")}</FieldLabel>
            <TextInput
              id="propertyType"
              value={form.propertyType ?? ""}
              onChange={(e) => update("propertyType", e.target.value || undefined)}
              placeholder="condo, apartment…"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="areaMin">Area min (m²)</FieldLabel>
              <TextInput
                id="areaMin"
                type="number"
                inputMode="numeric"
                value={form.areaMin ?? ""}
                onChange={(e) => update("areaMin", toNum(e.target.value))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="areaMax">Area max (m²)</FieldLabel>
              <TextInput
                id="areaMax"
                type="number"
                inputMode="numeric"
                value={form.areaMax ?? ""}
                onChange={(e) => update("areaMax", toNum(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="bedrooms">{t("search.bedrooms")}</FieldLabel>
              <TextInput
                id="bedrooms"
                type="number"
                inputMode="numeric"
                value={form.bedrooms ?? ""}
                onChange={(e) => update("bedrooms", toNum(e.target.value))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="bathrooms">{t("search.bathrooms")}</FieldLabel>
              <TextInput
                id="bathrooms"
                type="number"
                inputMode="numeric"
                value={form.bathrooms ?? ""}
                onChange={(e) => update("bathrooms", toNum(e.target.value))}
              />
            </div>
          </div>

          <div>
            <span
              id="amenities-label"
              className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground"
            >
              {t("search.amenities")}
            </span>
            <div role="group" aria-labelledby="amenities-label" className="flex flex-wrap gap-2">
              {COMMON_AMENITIES.map((code) => {
                const active = (form.amenities ?? []).includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAmenity(code)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border text-muted-foreground hover:border-foreground"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="amenityMode">{t("search.amenityMatch")}</FieldLabel>
              <Select
                id="amenityMode"
                value={form.amenityMode ?? "all"}
                onChange={(e) => update("amenityMode", e.target.value as "all" | "any")}
              >
                <option value="all">{t("search.all")}</option>
                <option value="any">{t("search.any")}</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sort">{t("search.sort")}</FieldLabel>
              <Select
                id="sort"
                value={form.sort ?? "updated_desc"}
                onChange={(e) => update("sort", e.target.value as SearchSort)}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.key)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button onClick={applyFilters} className="flex-1">
              {t("search.apply")}</Button>
            <GhostButton onClick={reset}>{t("search.reset")}</GhostButton>
          </div>
        </aside>

        {/* Results */}
        <section>
          <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
            <span className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
              {isLoading ? "Searching…" : `${formatNumber(total)} results`}
            </span>
          </div>

          {error ? (
            <Notice tone="error">{t("search.loadError")}</Notice>
          ) : isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <ListingCardSkeleton key={i} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Notice>{t("search.noResults")}</Notice>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((listing) => (
                <ListingResultCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}

          <div ref={sentinelRef} className="h-12" />
          {isFetchingNextPage ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Spinner /></div>}>
      <SearchInner />
    </Suspense>
  );
}
