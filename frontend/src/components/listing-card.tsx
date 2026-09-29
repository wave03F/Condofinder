import Link from "next/link";
import { Badge } from "@/components/ui/atoms";
import { ListingImage } from "@/components/listing-image";
import { formatArea, formatBaht } from "@/lib/format";
import type { Listing, ListingImageRef } from "@/lib/types";

interface ListingCardProps {
  id: string;
  title: string;
  price: number;
  propertyType: string;
  /** Optional secondary line (e.g. district, project name). */
  subtitle?: string | null;
  areaSqm?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  /** Optional trailing metric shown top-right (e.g. distance). */
  metric?: string | null;
  /** Images for the thumbnail (primary is preferred, else the first one). */
  images?: ListingImageRef[];
}

/** Picks the primary image, falling back to the first one. */
function pickThumb(images?: ListingImageRef[]): ListingImageRef | null {
  if (!images || images.length === 0) return null;
  return images.find((img) => img.isPrimary) ?? images[0];
}

/** Minimal hairline card linking to the listing detail page. */
export function ListingCard(props: ListingCardProps) {
  const { id, title, price, propertyType, subtitle, areaSqm, bedrooms, bathrooms, metric, images } =
    props;
  const thumb = pickThumb(images);
  return (
    <Link
      href={`/listings/${id}`}
      className="group flex flex-col justify-between overflow-hidden border border-border transition-colors hover:border-foreground"
    >
      {/* Thumbnail band — primary image, or a neutral placeholder. */}
      <div className="aspect-[16/10] w-full overflow-hidden border-b border-border">
        {thumb ? (
          <ListingImage
            listingId={id}
            imageId={thumb.id}
            alt={title}
            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[repeating-linear-gradient(135deg,transparent,transparent_11px,rgba(0,0,0,0.03)_12px)]">
            <span className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
              No image
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <Badge>{propertyType}</Badge>
            {metric ? (
              <span className="text-xs tabular-nums text-muted-foreground">{metric}</span>
            ) : null}
          </div>
          <h3 className="mt-3 line-clamp-2 text-base font-medium leading-snug text-foreground">
            {title}
          </h3>
          {subtitle ? <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        <div className="mt-5 flex items-end justify-between">
          <span className="text-lg tabular-nums text-foreground">{formatBaht(price)}</span>
          <div className="flex gap-3 text-[11px] uppercase tracking-wide text-muted-foreground">
            {areaSqm != null ? <span>{formatArea(areaSqm)}</span> : null}
            {bedrooms != null ? <span>{bedrooms} bd</span> : null}
            {bathrooms != null ? <span>{bathrooms} ba</span> : null}
          </div>
        </div>
      </div>
    </Link>
  );
}

/** Convenience wrapper for a full Listing object (search results). */
export function ListingResultCard({ listing, metric }: { listing: Listing; metric?: string | null }) {
  return (
    <ListingCard
      id={listing.id}
      title={listing.title}
      price={listing.price}
      propertyType={listing.propertyType}
      subtitle={listing.district ?? listing.projectName}
      areaSqm={listing.areaSqm}
      bedrooms={listing.bedrooms}
      bathrooms={listing.bathrooms}
      metric={metric}
      images={listing.images}
    />
  );
}
