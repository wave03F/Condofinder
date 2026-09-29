"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { chatApi, favoritesApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { Button, GhostButton } from "@/components/ui/atoms";
import { AddToComparison } from "@/components/add-to-comparison";
import { ShareButton } from "@/components/share-button";

/**
 * User actions on a listing detail page: save to favorites and contact the
 * agent (start a conversation). Both require authentication; unauthenticated
 * users are sent to /login. Contacting is only offered to role USER.
 */
export function ListingActions({ listingId }: { listingId: string }) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { t } = useLocale();
  const [favorited, setFavorited] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Seed the favorite toggle from the server so a previously-saved listing
  // shows "Saved" on return instead of "Save to favorites".
  const { data: status } = useQuery({
    queryKey: ["favorite-status", listingId],
    queryFn: ({ signal }) => favoritesApi.status(listingId, signal),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });
  useEffect(() => {
    if (status) setFavorited(status.favorited);
  }, [status]);

  const favorite = useMutation({
    mutationFn: async (next: boolean) => {
      if (next) {
        await favoritesApi.add(listingId);
      } else {
        await favoritesApi.remove(listingId);
      }
    },
    onMutate: (next: boolean) => {
      // Optimistic toggle.
      const prev = favorited;
      setFavorited(next);
      setMsg(null);
      return { prev };
    },
    onSuccess: (_data, next) => {
      setMsg(next ? t("listing.savedToFavorites") : t("listing.removedFromFavorites"));
    },
    onError: (_e, _next, ctx) => {
      if (ctx) setFavorited(ctx.prev);
      setMsg(t("listing.favError"));
    },
  });

  const contact = useMutation({
    mutationFn: () => chatApi.start(listingId),
    onSuccess: (conv) => router.push(`/messages/${conv.id}`),
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) {
        setMsg(t("listing.contactSelfError"));
      } else {
        setMsg(t("listing.contactError"));
      }
    },
  });

  if (!isAuthenticated) {
    return (
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={() => router.push("/login")}>{t("listing.signInToSave")}</Button>
        <ShareButton path={`/listings/${listingId}`} />
        <span className="text-xs text-muted-foreground">{t("listing.signInHint")}</span>
      </div>
    );
  }

  const canContact = !user?.role || user.role === "USER";

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => favorite.mutate(!favorited)}
          disabled={favorite.isPending}
          aria-pressed={favorited}
        >
          {favorite.isPending
            ? favorited
              ? t("listing.saving")
              : t("listing.removing")
            : favorited
              ? t("listing.saved")
              : t("listing.saveToFavorites")}
        </Button>
        {canContact ? (
          <GhostButton onClick={() => contact.mutate()} disabled={contact.isPending}>
            {contact.isPending ? t("listing.starting") : t("listing.contactAgent")}
          </GhostButton>
        ) : null}
        <AddToComparison listingId={listingId} />
        <ShareButton path={`/listings/${listingId}`} />
      </div>
      {msg ? (
        <p role="status" aria-live="polite" className="mt-2 text-xs text-muted-foreground">
          {msg}
        </p>
      ) : null}
    </div>
  );
}
