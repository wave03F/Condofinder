"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { spatialApi } from "@/lib/api";
import type { NearestTransitQuery, TransitType } from "@/lib/types";
import { ListingCard } from "@/components/listing-card";
import { Badge, Button, Eyebrow, FieldLabel, Notice, Select, Spinner, TextInput } from "@/components/ui/atoms";
import { formatDistance } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";

export default function NearestTransitPage() {
  const { t } = useLocale();
  const [stationType, setStationType] = useState<TransitType>("both");
  const [maxDistanceM, setMaxDistanceM] = useState("800");
  const [applied, setApplied] = useState<NearestTransitQuery | null>(null);

  const query = useMemo<NearestTransitQuery | null>(() => applied, [applied]);

  const { data, error, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: ["nearest-transit", query],
      enabled: query !== null,
      queryFn: ({ pageParam, signal }) =>
        spatialApi.nearestTransit(
          { ...(query as NearestTransitQuery), cursor: pageParam, pageSize: 20 },
          signal,
        ),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setApplied({
      stationType,
      maxDistanceM: maxDistanceM ? Number(maxDistanceM) : undefined,
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{t("transit.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-foreground">{t("transit.title")}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Approved listings within walking distance of a transit station, ordered by
          distance to the nearest station. Distance accepts 100–10,000 m.
        </p>
      </header>

      <form onSubmit={submit} className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:items-end">
        <div>
          <FieldLabel htmlFor="transit-type">{t("transit.stationType")}</FieldLabel>
          <Select id="transit-type" value={stationType} onChange={(e) => setStationType(e.target.value as TransitType)}>
            <option value="both">{t("transit.bothTypes")}</option>
            <option value="BTS">{t("transit.btsOnly")}</option>
            <option value="MRT">{t("transit.mrtOnly")}</option>
          </Select>
        </div>
        <div>
          <FieldLabel htmlFor="transit-max">{t("transit.maxDistance")}</FieldLabel>
          <TextInput
            id="transit-max"
            value={maxDistanceM}
            onChange={(e) => setMaxDistanceM(e.target.value)}
            type="number"
            inputMode="numeric"
            min={100}
            max={10000}
          />
        </div>
        <Button type="submit">{t("transit.search")}</Button>
      </form>

      {query === null ? (
        <Notice>{t("transit.prompt")}</Notice>
      ) : error ? (
        <Notice tone="error">{t("transit.error")}</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <Notice>{t("transit.empty")}</Notice>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.id} className="space-y-2">
                <ListingCard
                  id={r.id}
                  title={r.title}
                  price={r.price}
                  propertyType={r.property_type}
                  metric={formatDistance(r.transit_distance_m)}
                />
                <div className="flex items-center gap-2 px-1">
                  <Badge>{r.station_type}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {r.station_name} · {r.station_line}
                  </span>
                </div>
              </div>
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
