"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { listingsApi } from "@/lib/api";
import type { Listing, StationNear } from "@/lib/types";
import { Badge, Eyebrow, GhostButton, Notice, Spinner } from "@/components/ui/atoms";
import { ListingActions } from "@/components/listing-actions";
import { formatArea, formatBaht, formatDistance } from "@/lib/format";

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const { data, error, isLoading } = useQuery<Listing>({
    queryKey: ["listing", id],
    enabled: !!id,
    queryFn: ({ signal }) => listingsApi.byId(id as string, signal),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Notice>This listing is unavailable. It may not exist or is not approved.</Notice>
        <div className="mt-6 text-center">
          <Link href="/search">
            <GhostButton>Back to search</GhostButton>
          </Link>
        </div>
      </div>
    );
  }

  const l = data;
  const pricePerSqm = l.areaSqm > 0 ? l.price / l.areaSqm : null;
  const hasCoords = l.latitude != null && l.longitude != null;

  return (
    <article className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/search" className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground">
        ← Back to search
      </Link>

      <header className="mt-4 border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{l.propertyType}</Badge>
          {l.district ? <span className="text-xs text-muted-foreground">{l.district}</span> : null}
        </div>
        <h1 className="mt-3 text-3xl font-medium leading-tight tracking-tight">{l.title}</h1>
        {l.projectName ? <p className="mt-1 text-sm text-muted-foreground">{l.projectName}</p> : null}
        <p className="mt-4 text-2xl tabular-nums">{formatBaht(l.price)}</p>
        {pricePerSqm ? (
          <p className="text-xs text-muted-foreground">{formatBaht(Math.round(pricePerSqm))} / m²</p>
        ) : null}
      </header>

      {/* User actions: save to favorites, contact the agent. */}
      <ListingActions listingId={l.id} />

      {/* Image band — the read URL endpoint requires auth, so we render a
          neutral placeholder band rather than a broken image. */}
      <div className="mt-6 flex aspect-[16/7] items-center justify-center border border-border bg-[repeating-linear-gradient(135deg,transparent,transparent_11px,rgba(0,0,0,0.03)_12px)]">
        <Eyebrow>
          {l.images.length > 0 ? `${l.images.length} image(s) — sign in to view` : "No images"}
        </Eyebrow>
      </div>

      {/* Key facts */}
      <dl className="mt-8 grid grid-cols-2 gap-y-5 border-b border-border pb-8 sm:grid-cols-4">
        <Fact label="Area" value={formatArea(l.areaSqm)} />
        <Fact label="Bedrooms" value={String(l.bedrooms)} />
        <Fact label="Bathrooms" value={String(l.bathrooms)} />
        <Fact label="Floor" value={l.floor != null ? String(l.floor) : "—"} />
      </dl>

      {/* Description */}
      {l.description ? (
        <section className="mt-8">
          <Eyebrow>Description</Eyebrow>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/70">
            {l.description}
          </p>
        </section>
      ) : null}

      {/* Amenities */}
      {l.amenityCodes.length > 0 ? (
        <section className="mt-8">
          <Eyebrow>Amenities</Eyebrow>
          <div className="mt-3 flex flex-wrap gap-2">
            {l.amenityCodes.map((code) => (
              <Badge key={code}>{code}</Badge>
            ))}
          </div>
        </section>
      ) : null}

      {/* Location */}
      <section className="mt-8">
        <Eyebrow>Location</Eyebrow>
        <p className="mt-3 text-sm text-foreground/70">
          {[l.address, l.subdistrict, l.district].filter(Boolean).join(", ") || "—"}
        </p>
        {hasCoords ? (
          <p className="mt-2 text-xs tabular-nums text-muted-foreground">
            {l.latitude?.toFixed(5)}, {l.longitude?.toFixed(5)}
          </p>
        ) : null}

        {/* Nearest transit stations (PostGIS) */}
        <NearestTransit listingId={l.id} />

        <div className="mt-4 flex gap-3">
          {hasCoords ? (
            <Link
              href={`/search/radius?lat=${l.latitude}&lng=${l.longitude}`}
              className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Nearby listings →
            </Link>
          ) : null}
          <Link
            href="/map"
            className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Open map →
          </Link>
        </div>
      </section>
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

/** Nearest transit stations to this listing, from the PostGIS spatial endpoint. */
function NearestTransit({ listingId }: { listingId: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["listing-transit", listingId],
    queryFn: ({ signal }) => listingsApi.stationsNear(listingId, 3, signal),
  });

  const stations: StationNear[] = data?.items ?? [];

  if (isLoading) {
    return (
      <div className="mt-4">
        <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">Nearest transit</p>
        <p className="mt-2 text-xs text-muted-foreground">Loading…</p>
      </div>
    );
  }
  if (error || stations.length === 0) return null;

  return (
    <div className="mt-5">
      <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">Nearest transit</p>
      <ul className="mt-3 space-y-2">
        {stations.map((s) => (
          <li
            key={s.station_id}
            className="flex items-center justify-between border-b border-border pb-2 text-sm"
          >
            <span className="flex items-center gap-2">
              <Badge>{s.station_type}</Badge>
              <span className="text-foreground/80">{s.station_name}</span>
              <span className="text-xs text-muted-foreground">{s.station_line}</span>
            </span>
            <span className="tabular-nums text-muted-foreground">{formatDistance(s.distance_m)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
