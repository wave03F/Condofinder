"use client";

import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { listingsApi } from "@/lib/api";

interface ListingImageProps {
  listingId: string;
  imageId: string;
  alt: string;
  className?: string;
  /** object-fit for the underlying <img>. Defaults to "cover". */
  fit?: "cover" | "contain";
}

/**
 * Renders a single listing image by resolving its short-lived presigned read
 * URL from the public `GET /listings/:id/images/:imageId/url` endpoint.
 *
 * The read URL is signed and expires (<= 60m), so it is fetched at render time
 * and cached for a few minutes. While loading (or if the URL cannot be
 * resolved) a neutral hatched placeholder is shown instead of a broken image.
 */
export function ListingImage({ listingId, imageId, alt, className, fit = "cover" }: ListingImageProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["image-url", listingId, imageId],
    queryFn: ({ signal }) => listingsApi.imageUrl(listingId, imageId, signal),
    // Presigned URLs are valid ~60m; refetch well before expiry.
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });

  const placeholder =
    "bg-[repeating-linear-gradient(135deg,transparent,transparent_11px,rgba(0,0,0,0.03)_12px)]";

  if (isLoading || isError || !data?.url) {
    return (
      <div
        className={cn("flex items-center justify-center border border-border", placeholder, className)}
        aria-hidden={isLoading ? undefined : true}
      >
        {isLoading ? (
          <span className="sr-only">Loading image…</span>
        ) : (
          <span className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
            No preview
          </span>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={data.url}
      alt={alt}
      loading="lazy"
      className={cn(fit === "cover" ? "object-cover" : "object-contain", className)}
    />
  );
}
