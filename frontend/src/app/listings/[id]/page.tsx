"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listingsApi } from "@/lib/api";
import { dealsApi } from "@/lib/api";
import type { Listing, StationNear } from "@/lib/types";
import { Badge, Eyebrow, GhostButton, Notice, Spinner } from "@/components/ui/atoms";
import { ListingActions } from "@/components/listing-actions";
import { ListingImage } from "@/components/listing-image";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-context";
import { formatArea, formatBaht, formatDistance } from "@/lib/format";

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { t } = useLocale();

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
        <Notice>{t("listing.unavailable")}</Notice>
        <div className="mt-6 text-center">
          <Link href="/search">
            <GhostButton>{t("listing.backToSearch")}</GhostButton>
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
        {t("listing.backShort")}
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

      {/* Agent rating (deterministic aggregate from completed-deal reviews). */}
      <AgentRatingLine agentId={l.agentId} />

      {/* Image gallery — resolves presigned read URLs from the public endpoint. */}
      <Gallery listingId={l.id} images={l.images} title={l.title} />

      {/* Key facts */}
      <dl className="mt-8 grid grid-cols-2 gap-y-5 border-b border-border pb-8 sm:grid-cols-4">
        <Fact label={t("listing.area")} value={formatArea(l.areaSqm)} />
        <Fact label={t("listing.bedrooms")} value={String(l.bedrooms)} />
        <Fact label={t("listing.bathrooms")} value={String(l.bathrooms)} />
        <Fact label={t("listing.floor")} value={l.floor != null ? String(l.floor) : "—"} />
      </dl>

      {/* Description */}
      {l.description ? (
        <section className="mt-8">
          <Eyebrow>{t("listing.description")}</Eyebrow>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/70">
            {l.description}
          </p>
        </section>
      ) : null}

      {/* Amenities */}
      {l.amenityCodes.length > 0 ? (
        <section className="mt-8">
          <Eyebrow>{t("listing.amenities")}</Eyebrow>
          <div className="mt-3 flex flex-wrap gap-2">
            {l.amenityCodes.map((code) => (
              <Badge key={code}>{code}</Badge>
            ))}
          </div>
        </section>
      ) : null}

      {/* Location */}
      <section className="mt-8">
        <Eyebrow>{t("listing.location")}</Eyebrow>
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
              {t("listing.nearbyListings")}
            </Link>
          ) : null}
          <Link
            href="/map"
            className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {t("listing.openMap")}
          </Link>
        </div>
      </section>
    </article>
  );
}

/**
 * Image gallery: a large main image plus a thumbnail strip. Each image resolves
 * its own short-lived presigned read URL via the public image endpoint.
 */
function Gallery({
  listingId,
  images,
  title,
}: {
  listingId: string;
  images: Listing["images"];
  title: string;
}) {
  const { t } = useLocale();
  const [active, setActive] = useState(0);

  if (!images || images.length === 0) {
    return (
      <div className="mt-6 flex aspect-[16/7] items-center justify-center border border-border bg-[repeating-linear-gradient(135deg,transparent,transparent_11px,rgba(0,0,0,0.03)_12px)]">
        <Eyebrow>{t("listing.noImages")}</Eyebrow>
      </div>
    );
  }

  // Prefer the primary image first.
  const ordered = [...images].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  const current = ordered[Math.min(active, ordered.length - 1)];

  return (
    <div className="mt-6">
      <div className="aspect-[16/9] w-full overflow-hidden border border-border">
        <ListingImage
          listingId={listingId}
          imageId={current.id}
          alt={`${title} — image ${active + 1} of ${ordered.length}`}
          className="h-full w-full"
        />
      </div>

      {ordered.length > 1 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {ordered.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1}`}
              aria-current={i === active}
              className={cn(
                "aspect-square h-16 w-16 shrink-0 overflow-hidden border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                i === active ? "border-foreground" : "border-border hover:border-foreground",
              )}
            >
              <ListingImage
                listingId={listingId}
                imageId={img.id}
                alt=""
                className="h-full w-full"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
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

/** Shows the agent's aggregate star rating (from completed-deal reviews). */
function AgentRatingLine({ agentId }: { agentId: string }) {
  const { t } = useLocale();
  const { data } = useQuery({
    queryKey: ["agent-rating", agentId],
    queryFn: ({ signal }) => dealsApi.agentRating(agentId, signal),
    staleTime: 60 * 1000,
  });

  if (!data) return null;

  return (
    <div className="mt-4 flex items-center gap-2 text-sm">
      <span className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
        {t("agent.rating")}
      </span>
      {data.count > 0 && data.average != null ? (
        <span className="flex items-center gap-1 text-foreground">
          <span aria-hidden="true">★</span>
          <span className="tabular-nums font-medium">{data.average.toFixed(2)}</span>
          <span className="text-muted-foreground">
            ({data.count} {t("agent.reviewsCount")})
          </span>
        </span>
      ) : (
        <span className="text-muted-foreground">{t("agent.noRating")}</span>
      )}
    </div>
  );
}

/** Nearest transit stations to this listing, from the PostGIS spatial endpoint. */
function NearestTransit({ listingId }: { listingId: string }) {
  const { t } = useLocale();
  const { data, isLoading, error } = useQuery({
    queryKey: ["listing-transit", listingId],
    queryFn: ({ signal }) => listingsApi.stationsNear(listingId, 3, signal),
  });

  const stations: StationNear[] = data?.items ?? [];

  if (isLoading) {
    return (
      <div className="mt-4">
        <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">{t("listing.nearestTransit")}</p>
        <p className="mt-2 text-xs text-muted-foreground">{t("listing.loading")}</p>
      </div>
    );
  }
  if (error || stations.length === 0) return null;

  return (
    <div className="mt-5">
      <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">{t("listing.nearestTransit")}</p>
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
