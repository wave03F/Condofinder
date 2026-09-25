"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { listingsApi } from "@/lib/api";
import type { Listing } from "@/lib/types";
import { Badge, Eyebrow, GhostButton, Notice, Spinner } from "@/components/ui/atoms";
import { ListingActions } from "@/components/listing-actions";
import { formatArea, formatBaht } from "@/lib/format";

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
      <Link href="/search" className="text-[11px] uppercase tracking-[0.15em] text-black/40 hover:text-black">
        ← Back to search
      </Link>

      <header className="mt-4 border-b border-black/10 pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{l.propertyType}</Badge>
          {l.district ? <span className="text-xs text-black/40">{l.district}</span> : null}
        </div>
        <h1 className="mt-3 text-3xl font-medium leading-tight tracking-tight">{l.title}</h1>
        {l.projectName ? <p className="mt-1 text-sm text-black/50">{l.projectName}</p> : null}
        <p className="mt-4 text-2xl tabular-nums">{formatBaht(l.price)}</p>
        {pricePerSqm ? (
          <p className="text-xs text-black/40">{formatBaht(Math.round(pricePerSqm))} / m²</p>
        ) : null}
      </header>

      {/* User actions: save to favorites, contact the agent. */}
      <ListingActions listingId={l.id} />

      {/* Image band — the read URL endpoint requires auth, so we render a
          neutral placeholder band rather than a broken image. */}
      <div className="mt-6 flex aspect-[16/7] items-center justify-center border border-black/10 bg-[repeating-linear-gradient(135deg,transparent,transparent_11px,rgba(0,0,0,0.03)_12px)]">
        <Eyebrow>
          {l.images.length > 0 ? `${l.images.length} image(s) — sign in to view` : "No images"}
        </Eyebrow>
      </div>

      {/* Key facts */}
      <dl className="mt-8 grid grid-cols-2 gap-y-5 border-b border-black/10 pb-8 sm:grid-cols-4">
        <Fact label="Area" value={formatArea(l.areaSqm)} />
        <Fact label="Bedrooms" value={String(l.bedrooms)} />
        <Fact label="Bathrooms" value={String(l.bathrooms)} />
        <Fact label="Floor" value={l.floor != null ? String(l.floor) : "—"} />
      </dl>

      {/* Description */}
      {l.description ? (
        <section className="mt-8">
          <Eyebrow>Description</Eyebrow>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-black/70">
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
        <p className="mt-3 text-sm text-black/70">
          {[l.address, l.subdistrict, l.district].filter(Boolean).join(", ") || "—"}
        </p>
        {hasCoords ? (
          <p className="mt-2 text-xs tabular-nums text-black/40">
            {l.latitude?.toFixed(5)}, {l.longitude?.toFixed(5)}
          </p>
        ) : null}
        <div className="mt-4 flex gap-3">
          {hasCoords ? (
            <Link
              href={`/search/radius?lat=${l.latitude}&lng=${l.longitude}`}
              className="text-[11px] uppercase tracking-[0.15em] text-black/50 underline-offset-4 hover:text-black hover:underline"
            >
              Nearby listings →
            </Link>
          ) : null}
          <Link
            href="/map"
            className="text-[11px] uppercase tracking-[0.15em] text-black/50 underline-offset-4 hover:text-black hover:underline"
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
      <dt className="text-[11px] uppercase tracking-[0.15em] text-black/40">{label}</dt>
      <dd className="mt-1 text-lg tabular-nums text-black">{value}</dd>
    </div>
  );
}
