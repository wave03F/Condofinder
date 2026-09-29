"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { comparisonsApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { ComparisonListResponse } from "@/lib/types";
import { GhostButton, Spinner } from "@/components/ui/atoms";

/**
 * "Add to comparison" control for a listing. Lets an authenticated user pick an
 * existing comparison list (or create a new one) and adds this listing to it —
 * removing the need to copy/paste listing ids on the comparison page.
 *
 * Renders as a compact button that expands into a small picker panel.
 */
export function AddToComparison({
  listingId,
  variant = "ghost",
}: {
  listingId: string;
  variant?: "ghost" | "link";
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Close on Escape (returning focus to the trigger) and on outside click.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setMsg(null);
        triggerRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setMsg(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const lists = useQuery<ComparisonListResponse>({
    queryKey: ["comparisons"],
    enabled: isAuthenticated && open,
    queryFn: ({ signal }) => comparisonsApi.list(signal),
  });

  const addTo = useMutation({
    mutationFn: (comparisonId: string) => comparisonsApi.addMember(comparisonId, listingId),
    onSuccess: (res, comparisonId) => {
      queryClient.invalidateQueries({ queryKey: ["comparison", comparisonId] });
      queryClient.invalidateQueries({ queryKey: ["comparisons"] });
      setMsg(res.added === false ? "Already in that list." : "Added to comparison.");
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) setMsg("That list is full (max 4).");
      else setMsg("Could not add to comparison.");
    },
  });

  const createAndAdd = useMutation({
    mutationFn: async () => {
      const created = await comparisonsApi.create(newName.trim());
      await comparisonsApi.addMember(created.id, listingId);
      return created;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["comparisons"] });
      setMsg(null);
      router.push(`/comparisons/${created.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422)
        setMsg("You've reached the maximum of 10 lists.");
      else setMsg("Could not create the list.");
    },
  });

  if (!isAuthenticated) return null;

  const trigger =
    variant === "link" ? (
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Add to comparison
      </button>
    ) : (
      <GhostButton ref={triggerRef} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Add to comparison
      </GhostButton>
    );

  return (
    <div ref={containerRef} className="relative inline-block">
      {trigger}

      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Add to a comparison list"
          className="absolute left-0 z-20 mt-2 w-64 border border-border bg-background p-3 shadow-lg"
        >
          <p className="mb-2 text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
            Add to a list
          </p>

          {lists.isLoading ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : lists.data && lists.data.items.length > 0 ? (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {lists.data.items.map((c) => {
                const full = c.memberCount >= 4;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={full || addTo.isPending}
                      onClick={() => {
                        setMsg(null);
                        addTo.mutate(c.id);
                      }}
                      className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="truncate">{c.name}</span>
                      <span className="ml-2 shrink-0 text-[11px] text-muted-foreground">
                        {c.memberCount}/4
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-2 text-xs text-muted-foreground">No lists yet — create one below.</p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim()) {
                setMsg(null);
                createAndAdd.mutate();
              }
            }}
            className="mt-3 border-t border-border pt-3"
          >
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New list name…"
              maxLength={100}
              className="w-full border-b border-border bg-transparent py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
            />
            <button
              type="submit"
              disabled={createAndAdd.isPending || !newName.trim()}
              className="mt-2 w-full rounded-full bg-foreground px-4 py-1.5 text-[11px] uppercase tracking-[0.15em] text-background transition-opacity hover:opacity-80 disabled:opacity-40"
            >
              {createAndAdd.isPending ? "Creating…" : "Create & add"}
            </button>
          </form>

          {msg ? (
            <p role="status" aria-live="polite" className="mt-2 text-xs text-muted-foreground">
              {msg}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setMsg(null);
            }}
            className="mt-2 w-full text-center text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
          >
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}
