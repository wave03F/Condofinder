"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { spatialApi } from "@/lib/api";
import type { RadiusQuery } from "@/lib/types";
import { ListingCard } from "@/components/listing-card";
import { Button, Eyebrow, FieldLabel, Notice, Spinner, TextInput } from "@/components/ui/atoms";
import { formatDistance, formatNumber } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";

export default function RadiusPage() {
  const { t } = useLocale();
  const [lat, setLat] = useState("13.7466");
  const [lng, setLng] = useState("100.5347");
  const [radiusKm, setRadiusKm] = useState("2");
  const [applied, setApplied] = useState<RadiusQuery | null>(null);

  const query = useMemo<RadiusQuery | null>(() => applied, [applied]);

  const { data, error, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: ["radius", query],
      enabled: query !== null,
      queryFn: ({ pageParam, signal }) =>
        spatialApi.radius({ ...(query as RadiusQuery), cursor: pageParam, pageSize: 20 }, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setApplied({ lat: Number(lat), lng: Number(lng), radiusKm: Number(radiusKm) });
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{t("radius.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-foreground">{t("radius.title")}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Approved listings within {radiusKm || "—"} km of a point, ordered by distance.
          Radius accepts 0.1–50 km.
        </p>
      </header>

      <form onSubmit={submit} className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4 sm:items-end">
        <div>
          <FieldLabel htmlFor="radius-lat">{t("radius.lat")}</FieldLabel>
          <TextInput id="radius-lat" value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" />
        </div>
        <div>
          <FieldLabel htmlFor="radius-lng">{t("radius.lng")}</FieldLabel>
          <TextInput id="radius-lng" value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" />
        </div>
        <div>
          <FieldLabel htmlFor="radius-km">{t("radius.radiusKm")}</FieldLabel>
          <TextInput
            id="radius-km"
            value={radiusKm}
            onChange={(e) => setRadiusKm(e.target.value)}
            inputMode="decimal"
            type="number"
            min={0.1}
            max={50}
            step={0.1}
          />
        </div>
        <Button type="submit">{t("radius.search")}</Button>
      </form>

      {query === null ? (
        <Notice>{t("radius.prompt")}</Notice>
      ) : error ? (
        <Notice tone="error">{t("radius.error")}</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <Notice>{t("radius.empty")}</Notice>
      ) : (
        <>
          <p className="mb-4 text-xs uppercase tracking-[0.15em] text-muted-foreground">
            {formatNumber(total)} {t("radius.within")}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {rows.map((r) => (
              <ListingCard
                key={r.id}
                id={r.id}
                title={r.title}
                price={r.price}
                propertyType={r.property_type}
                metric={formatDistance(r.distance_m)}
              />
            ))}
          </div>
          {hasNextPage ? (
            <div className="mt-8 flex justify-center">
              <Button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                {isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
