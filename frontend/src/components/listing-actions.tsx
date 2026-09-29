"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { chatApi, favoritesApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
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
  const [favorited, setFavorited] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const favorite = useMutation({
    mutationFn: () => favoritesApi.add(listingId),
    onSuccess: () => {
      setFavorited(true);
      setMsg("Saved to favorites.");
    },
    onError: () => setMsg("Could not save. Please try again."),
  });

  const contact = useMutation({
    mutationFn: () => chatApi.start(listingId),
    onSuccess: (conv) => router.push(`/messages/${conv.id}`),
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) {
        setMsg("You can't contact yourself about your own listing.");
      } else {
        setMsg("Could not start a conversation.");
      }
    },
  });

  if (!isAuthenticated) {
    return (
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={() => router.push("/login")}>Sign in to save</Button>
        <ShareButton path={`/listings/${listingId}`} />
        <span className="text-xs text-muted-foreground">Sign in to save or contact the agent.</span>
      </div>
    );
  }

  const canContact = !user?.role || user.role === "USER";

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => favorite.mutate()} disabled={favorite.isPending || favorited}>
          {favorited ? "Saved ♥" : favorite.isPending ? "Saving…" : "Save to favorites"}
        </Button>
        {canContact ? (
          <GhostButton onClick={() => contact.mutate()} disabled={contact.isPending}>
            {contact.isPending ? "Starting…" : "Contact agent"}
          </GhostButton>
        ) : null}
        <AddToComparison listingId={listingId} />
        <ShareButton path={`/listings/${listingId}`} />
      </div>
      {msg ? <p className="mt-2 text-xs text-muted-foreground">{msg}</p> : null}
    </div>
  );
}
