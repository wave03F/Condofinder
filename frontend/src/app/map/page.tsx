"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { mapApi } from "@/lib/api";
import type { MapBoundsQuery, MapResponse } from "@/lib/types";
import type { LeafletBounds } from "@/components/leaflet-map";
import {
  Badge,
  Button,
  Eyebrow,
  FieldLabel,
  GhostButton,
  Notice,
  Spinner,
  TextInput,
} from "@/components/ui/atoms";
import { formatNumber } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";

// Leaflet needs the browser (window); load the map only on the client.
const LeafletMap = dynamic(() => import("@/components/leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center border border-border">
      <Spinner />
    </div>
  ),
});

// Default view: central Bangkok.
const DEFAULT_CENTER: [number, number] = [13.7466, 100.5347];
const DEFAULT_ZOOM = 12;
const DEFAULT_BOUNDS: LeafletBounds = {
  minLat: 13.68,
  minLng: 100.48,
  maxLat: 13.82,
  maxLng: 100.62,
};

export default function MapPage() {
  const { t } = useLocale();
  const [bounds, setBounds] = useState<LeafletBounds>(DEFAULT_BOUNDS);
  const [priceMin, setPriceMin] = useState<string>("");
  const [priceMax, setPriceMax] = useState<string>("");
  const [propertyType, setPropertyType] = useState<string>("");
  // Bumping this key forces the map to recentre (Reset view).
  const [viewKey, setViewKey] = useState(0);

  // Debounce bounds updates so a drag doesn't fire a query on every frame.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleBounds = (b: LeafletBounds) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setBounds(b), 300);
  };

  const query: MapBoundsQuery = useMemo(
    () => ({
      ...bounds,
      priceMin: priceMin ? Number(priceMin) : undefined,
      priceMax: priceMax ? Number(priceMax) : undefined,
      propertyType: propertyType || undefined,
    }),
    [bounds, priceMin, priceMax, propertyType],
  );

  const { data, isLoading, error } = useQuery<MapResponse>({
    queryKey: ["map", query],
    queryFn: ({ signal }) => mapApi.data(query, signal),
  });

  const resetView = () => {
    setBounds(DEFAULT_BOUNDS);
    setViewKey((k) => k + 1);
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{t("map.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-foreground">
          {t("map.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t("map.hint")}</p>
      </header>

      {/* Filters */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <FieldLabel htmlFor="map-priceMin">{t("map.priceMin")}</FieldLabel>
          <TextInput id="map-priceMin" type="number" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} />
        </div>
        <div>
          <FieldLabel htmlFor="map-priceMax">{t("map.priceMax")}</FieldLabel>
          <TextInput id="map-priceMax" type="number" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />
        </div>
        <div>
          <FieldLabel htmlFor="map-propertyType">{t("map.propertyType")}</FieldLabel>
          <TextInput
            id="map-propertyType"
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            placeholder={t("map.propertyTypePlaceholder")}
          />
        </div>
        <div className="flex items-end">
          <GhostButton onClick={resetView}>{t("map.resetView")}</GhostButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        {/* Real map */}
        <div className="relative overflow-hidden rounded-lg border border-border">
          <LeafletMap
            key={viewKey}
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            data={data}
            onBoundsChange={handleBounds}
          />
          {isLoading ? (
            <div className="pointer-events-none absolute right-3 top-3 z-[1000] rounded-full bg-background/90 px-3 py-1 text-xs text-muted-foreground shadow">
              <Spinner className="mr-1 inline h-3 w-3 align-middle" />
              {t("common.loading")}
            </div>
          ) : null}
        </div>

        {/* Side panel */}
        <aside className="space-y-4">
          {error ? (
            <Notice tone="error">{t("map.error")}</Notice>
          ) : (
            <>
              <div className="rounded-lg border border-border p-4">
                <Eyebrow>{t("map.result")}</Eyebrow>
                <p className="mt-2 text-2xl tabular-nums text-foreground">
                  {formatNumber(data?.total ?? 0)}
                </p>
                <p className="text-xs text-muted-foreground">{t("map.listingsInView")}</p>
                <div className="mt-3">
                  <Badge>{data?.mode === "clusters" ? t("map.clustered") : t("map.pins")}</Badge>
                </div>
              </div>
              <div className="rounded-lg border border-border p-4 text-xs text-muted-foreground">
                <Eyebrow>{t("map.bounds")}</Eyebrow>
                <dl className="mt-2 space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <dt>SW</dt>
                    <dd>
                      {bounds.minLat.toFixed(3)}, {bounds.minLng.toFixed(3)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>NE</dt>
                    <dd>
                      {bounds.maxLat.toFixed(3)}, {bounds.maxLng.toFixed(3)}
                    </dd>
                  </div>
                </dl>
              </div>
              <Link href="/search" className="block">
                <Button className="w-full">{t("map.listView")}</Button>
              </Link>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
