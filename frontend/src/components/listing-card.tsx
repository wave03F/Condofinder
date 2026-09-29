import Link from "next/link";
import { Badge } from "@/components/ui/atoms";
import { formatArea, formatBaht } from "@/lib/format";
import type { Listing } from "@/lib/types";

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
}

/** Minimal hairline card linking to the listing detail page. */
export function ListingCard(props: ListingCardProps) {
  const { id, title, price, propertyType, subtitle, areaSqm, bedrooms, bathrooms, metric } = props;
  return (
    <Link
      href={`/listings/${id}`}
      className="group flex flex-col justify-between border border-border p-5 transition-colors hover:border-foreground"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <Badge>{propertyType}</Badge>
          {metric ? <span className="text-xs tabular-nums text-muted-foreground">{metric}</span> : null}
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
    />
  );
}
