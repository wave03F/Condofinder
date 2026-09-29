"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { favoritesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ListingResultCard } from "@/components/listing-card";
import { Eyebrow, GhostButton, ListingCardSkeleton, Notice, Spinner } from "@/components/ui/atoms";
import { formatNumber } from "@/lib/format";

export default function FavoritesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["favorites"],
      enabled: isAuthenticated,
      queryFn: ({ pageParam, signal }) => favoritesApi.list(pageParam, 24, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });

  const remove = useMutation({
    mutationFn: (listingId: string) => favoritesApi.remove(listingId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["favorites"] }),
  });

  if (authLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!isAuthenticated) return null;

  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>Favorites</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Saved listings</h1>
        {!isLoading ? (
          <p className="mt-1 text-xs uppercase tracking-[0.15em] text-muted-foreground">
            {formatNumber(total)} saved
          </p>
        ) : null}
      </header>

      {error ? (
        <Notice>Could not load your favorites.</Notice>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Notice>You haven&apos;t saved any listings yet.</Notice>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((fav) =>
            fav.available ? (
              <div key={fav.favoriteId} className="relative">
                <ListingResultCard listing={fav.listing} />
                <button
                  type="button"
                  onClick={() => remove.mutate(fav.listing.id)}
                  className="absolute right-3 top-3 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div
                key={fav.favoriteId}
                className="flex flex-col justify-between border border-dashed border-border p-5 text-muted-foreground"
              >
                <p className="text-sm">This listing is no longer available.</p>
                <button
                  type="button"
                  onClick={() => remove.mutate(fav.listingId)}
                  className="mt-4 self-start text-[11px] uppercase tracking-wide underline underline-offset-4 hover:text-foreground"
                >
                  Remove
                </button>
              </div>
            ),
          )}
        </div>
      )}

      {hasNextPage ? (
        <div className="mt-8 flex justify-center">
          <GhostButton onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? "Loading…" : "Load more"}
          </GhostButton>
        </div>
      ) : null}
    </div>
  );
}
