"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { mapApi } from "@/lib/api";
import type { MapBoundsQuery, MapCluster, MapPin, MapResponse } from "@/lib/types";
import { Badge, Button, Eyebrow, FieldLabel, GhostButton, Notice, Spinner, TextInput } from "@/components/ui/atoms";
import { formatBahtCompact, formatNumber } from "@/lib/format";

// Default view: central Bangkok.
const DEFAULT_BOUNDS = { minLat: 13.68, minLng: 100.48, maxLat: 13.82, maxLng: 100.62 };

const VIEW_W = 720;
const VIEW_H = 520;

type Bounds = { minLat: number; minLng: number; maxLat: number; maxLng: number };

/** Linear projection of a lat/lng into the SVG viewport (equirectangular). */
function project(lat: number, lng: number, b: Bounds) {
  const x = ((lng - b.minLng) / (b.maxLng - b.minLng)) * VIEW_W;
  const y = VIEW_H - ((lat - b.minLat) / (b.maxLat - b.minLat)) * VIEW_H;
  return { x, y };
}

export default function MapPage() {
  const [bounds, setBounds] = useState<Bounds>(DEFAULT_BOUNDS);
  const [priceMin, setPriceMin] = useState<string>("");
  const [priceMax, setPriceMax] = useState<string>("");
  const [propertyType, setPropertyType] = useState<string>("");
  const [hover, setHover] = useState<{ x: number; y: number; label: string } | null>(null);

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

  // Pan/zoom via bounds manipulation (dependency-free).
  const pan = (dLat: number, dLng: number) =>
    setBounds((b) => ({
      minLat: b.minLat + dLat,
      maxLat: b.maxLat + dLat,
      minLng: b.minLng + dLng,
      maxLng: b.maxLng + dLng,
    }));

  const zoom = (factor: number) =>
    setBounds((b) => {
      const cLat = (b.minLat + b.maxLat) / 2;
      const cLng = (b.minLng + b.maxLng) / 2;
      const hLat = ((b.maxLat - b.minLat) / 2) * factor;
      const hLng = ((b.maxLng - b.minLng) / 2) * factor;
      return { minLat: cLat - hLat, maxLat: cLat + hLat, minLng: cLng - hLng, maxLng: cLng + hLng };
    });

  const latSpan = bounds.maxLat - bounds.minLat;
  const lngSpan = bounds.maxLng - bounds.minLng;
  const panLat = latSpan * 0.25;
  const panLng = lngSpan * 0.25;

  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>Map</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight">Explore by area</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Pins are shown when ≤ 500 listings match the current bounds; otherwise the
          server returns density clusters. Filters mirror search.
        </p>
      </header>

      {/* Filters */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <FieldLabel>Price min</FieldLabel>
          <TextInput type="number" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} />
        </div>
        <div>
          <FieldLabel>Price max</FieldLabel>
          <TextInput type="number" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />
        </div>
        <div>
          <FieldLabel>Property type</FieldLabel>
          <TextInput value={propertyType} onChange={(e) => setPropertyType(e.target.value)} placeholder="condo…" />
        </div>
        <div className="flex items-end">
          <GhostButton onClick={() => setBounds(DEFAULT_BOUNDS)}>Reset view</GhostButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        {/* Viewport */}
        <div className="relative overflow-hidden border border-border">
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="h-auto w-full bg-[repeating-linear-gradient(0deg,transparent,transparent_39px,rgba(0,0,0,0.04)_40px),repeating-linear-gradient(90deg,transparent,transparent_39px,rgba(0,0,0,0.04)_40px)]"
            role="img"
            aria-label="Listing map viewport"
          >
            {items.map((item, i) => {
              if (item.type === "cluster") {
                const c = item as MapCluster;
                const { x, y } = project(c.centroidLat, c.centroidLng, bounds);
                const r = Math.min(34, 10 + Math.log2(c.count + 1) * 4);
                return (
                  <g
                    key={`c-${i}`}
                    onMouseEnter={() => setHover({ x, y, label: `${formatNumber(c.count)} listings` })}
                    onMouseLeave={() => setHover(null)}
                  >
                    <circle cx={x} cy={y} r={r} fill="black" fillOpacity={0.08} stroke="black" strokeOpacity={0.3} />
                    <text x={x} y={y + 4} textAnchor="middle" className="fill-black text-[11px]">
                      {c.count}
                    </text>
                  </g>
                );
              }
              const p = item as MapPin;
              const { x, y } = project(p.latitude, p.longitude, bounds);
              return (
                <g
                  key={p.id}
                  onMouseEnter={() =>
                    setHover({ x, y, label: `${p.title} · ${formatBahtCompact(p.price)}` })
                  }
                  onMouseLeave={() => setHover(null)}
                >
                  <circle cx={x} cy={y} r={5} fill="black" />
                  <circle cx={x} cy={y} r={10} fill="black" fillOpacity={0.06} />
                </g>
              );
            })}

            {hover ? (
              <g pointerEvents="none">
                <rect
                  x={Math.min(hover.x + 8, VIEW_W - 210)}
                  y={Math.max(hover.y - 26, 4)}
                  width={200}
                  height={22}
                  fill="white"
                  stroke="black"
                  strokeOpacity={0.2}
                />
                <text
                  x={Math.min(hover.x + 14, VIEW_W - 204)}
                  y={Math.max(hover.y - 11, 19)}
                  className="fill-black text-[11px]"
                >
                  {hover.label.length > 34 ? `${hover.label.slice(0, 33)}…` : hover.label}
                </text>
              </g>
            ) : null}
          </svg>

          {/* Pan / zoom controls */}
          <div className="absolute right-3 top-3 grid grid-cols-3 gap-1">
            <span />
            <ControlBtn onClick={() => pan(panLat, 0)}>↑</ControlBtn>
            <span />
            <ControlBtn onClick={() => pan(0, -panLng)}>←</ControlBtn>
            <ControlBtn onClick={() => setBounds(DEFAULT_BOUNDS)}>○</ControlBtn>
            <ControlBtn onClick={() => pan(0, panLng)}>→</ControlBtn>
            <span />
            <ControlBtn onClick={() => pan(-panLat, 0)}>↓</ControlBtn>
            <span />
          </div>
          <div className="absolute bottom-3 right-3 flex gap-1">
            <ControlBtn onClick={() => zoom(0.7)}>+</ControlBtn>
            <ControlBtn onClick={() => zoom(1.4)}>−</ControlBtn>
          </div>

          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-white/60">
              <Spinner />
            </div>
          ) : null}
        </div>

        {/* Side panel */}
        <aside className="space-y-4">
          {error ? (
            <Notice>Could not load map data.</Notice>
          ) : (
            <>
              <div className="border border-border p-4">
                <Eyebrow>Result</Eyebrow>
                <p className="mt-2 text-2xl tabular-nums">{formatNumber(data?.total ?? 0)}</p>
                <p className="text-xs text-muted-foreground">listings in view</p>
                <div className="mt-3">
                  <Badge>{data?.mode === "clusters" ? "Clustered" : "Pins"}</Badge>
                </div>
              </div>
              <div className="border border-border p-4 text-xs text-muted-foreground">
                <Eyebrow>Bounds</Eyebrow>
                <dl className="mt-2 space-y-1 tabular-nums">
                  <div className="flex justify-between"><dt>SW</dt><dd>{bounds.minLat.toFixed(3)}, {bounds.minLng.toFixed(3)}</dd></div>
                  <div className="flex justify-between"><dt>NE</dt><dd>{bounds.maxLat.toFixed(3)}, {bounds.maxLng.toFixed(3)}</dd></div>
                </dl>
              </div>
              <Link href="/search" className="block">
                <Button className="w-full">List view</Button>
              </Link>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function ControlBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center border border-border bg-background text-sm text-foreground transition-colors hover:border-foreground"
    >
      {children}
    </button>
  );
}
