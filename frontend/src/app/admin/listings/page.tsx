"use client";

import { useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import type { AdminListingsQuery, ListingStatus } from "@/lib/types";
import {
  Badge,
  Button,
  Eyebrow,
  GhostButton,
  Notice,
  Spinner,
  TextInput,
} from "@/components/ui/atoms";
import { formatBaht } from "@/lib/format";

const STATUSES: ListingStatus[] = ["DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED", "ARCHIVED"];

const STATUS_TONE: Record<string, string> = {
  DRAFT: "border-black/20 text-black/60",
  PENDING_REVIEW: "border-amber-400 text-amber-700",
  APPROVED: "border-green-500 text-green-700",
  REJECTED: "border-red-400 text-red-600",
  ARCHIVED: "border-black/15 text-black/40",
};

export default function AdminListingsPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AdminListingsQuery>({ status: "PENDING_REVIEW" });
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [actionErr, setActionErr] = useState<string | null>(null);

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["admin-listings", filters],
      queryFn: ({ pageParam, signal }) =>
        adminApi.listListings({ ...filters, cursor: pageParam, pageSize: 25 }, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-listings"] });

  const approve = useMutation({
    mutationFn: (id: string) => adminApi.approve(id),
    onSuccess: invalidate,
    onError: () => setActionErr("Could not approve listing."),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.reject(id, reason),
    onSuccess: () => {
      setRejecting(null);
      setReason("");
      invalidate();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) setActionErr("A reason is required.");
      else setActionErr("Could not reject listing.");
    },
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <div>
      <header className="mb-6">
        <Eyebrow>Moderate</Eyebrow>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Listing queue</h1>
      </header>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilters({})}
          className={`rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors ${
            !filters.status
              ? "bg-black text-white"
              : "border border-black/15 text-black/50 hover:border-black"
          }`}
        >
          All
        </button>
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilters({ status: s })}
            className={`rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors ${
              filters.status === s
                ? "bg-black text-white"
                : "border border-black/15 text-black/50 hover:border-black"
            }`}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      {actionErr ? <Notice className="mb-4 text-red-600">{actionErr}</Notice> : null}

      {error ? (
        <Notice>Could not load listings.</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <Notice>No listings in this queue.</Notice>
      ) : (
        <>
          <p className="mb-3 text-xs uppercase tracking-[0.15em] text-black/40">{total} listings</p>
          <ul className="space-y-3">
            {rows.map((l) => (
              <li key={l.id} className="border border-black/10 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge className={STATUS_TONE[l.status] ?? "border-black/15 text-black/60"}>
                        {String(l.status).replace("_", " ")}
                      </Badge>
                      <span className="text-sm tabular-nums text-black/60">
                        {formatBaht(l.price)}
                      </span>
                    </div>
                    <Link
                      href={`/listings/${l.id}`}
                      className="mt-2 block truncate font-medium underline-offset-4 hover:underline"
                    >
                      {l.title}
                    </Link>
                    <p className="mt-1 text-xs text-black/40">
                      Owner {l.ownerId.slice(0, 10)}… · updated{" "}
                      {new Date(l.updatedAt).toLocaleDateString()}
                    </p>
                  </div>

                  {l.status === "PENDING_REVIEW" ? (
                    <div className="flex shrink-0 gap-2">
                      <Button
                        onClick={() => {
                          setActionErr(null);
                          approve.mutate(l.id);
                        }}
                        disabled={approve.isPending}
                        className="bg-green-700 px-4 py-1.5"
                      >
                        Approve
                      </Button>
                      <GhostButton
                        onClick={() => {
                          setActionErr(null);
                          setRejecting(l.id);
                          setReason("");
                        }}
                        className="border-red-300 text-red-600"
                      >
                        Reject
                      </GhostButton>
                    </div>
                  ) : null}
                </div>

                {rejecting === l.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (reason.trim()) reject.mutate({ id: l.id, reason: reason.trim() });
                    }}
                    className="mt-4 border-t border-black/10 pt-4"
                  >
                    <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-black/50">
                      Rejection reason (shown to the agent)
                    </label>
                    <TextInput
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Photos do not match the described unit."
                      maxLength={1000}
                      autoFocus
                    />
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="submit"
                        disabled={reject.isPending || !reason.trim()}
                        className="bg-red-600"
                      >
                        {reject.isPending ? "Rejecting…" : "Confirm reject"}
                      </Button>
                      <GhostButton onClick={() => setRejecting(null)}>Cancel</GhostButton>
                    </div>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>

          {hasNextPage ? (
            <div className="mt-6 flex justify-center">
              <GhostButton onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                {isFetchingNextPage ? "Loading…" : "Load more"}
              </GhostButton>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
