"use client";

import { useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import type { AdminListingsQuery, ListingStatus } from "@/lib/types";
import { formatBaht } from "@/lib/format";

const STATUSES: ListingStatus[] = ["DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED", "ARCHIVED"];

const STATUS_TONE: Record<string, string> = {
  DRAFT: "border-white/15 bg-white/5 text-slate-400",
  PENDING_REVIEW: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  APPROVED: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  REJECTED: "border-rose-400/40 bg-rose-400/10 text-rose-300",
  ARCHIVED: "border-white/15 bg-white/5 text-slate-500",
};

function cn(...cls: (string | false | undefined)[]): string {
  return cls.filter(Boolean).join(" ");
}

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
        <p className="text-[11px] uppercase tracking-[0.2em] text-sky-400">Moderate</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Listing queue</h1>
      </header>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilters({})}
          className={cn(
            "rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors",
            !filters.status
              ? "bg-sky-500/20 text-white ring-1 ring-sky-400/30"
              : "border border-white/10 text-slate-400 hover:border-sky-400/40 hover:text-white",
          )}
        >
          All
        </button>
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilters({ status: s })}
            className={cn(
              "rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors",
              filters.status === s
                ? "bg-sky-500/20 text-white ring-1 ring-sky-400/30"
                : "border border-white/10 text-slate-400 hover:border-sky-400/40 hover:text-white",
            )}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      {actionErr ? (
        <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {actionErr}
        </div>
      ) : null}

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
          <p className="mb-3 text-xs uppercase tracking-[0.15em] text-slate-500">{total} listings</p>
          <ul className="space-y-3">
            {rows.map((l) => (
              <li
                key={l.id}
                className="rounded-xl border border-white/10 bg-slate-900/70 p-4 transition-colors hover:border-white/20"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs uppercase tracking-wide",
                          STATUS_TONE[l.status] ?? "border-white/15 text-slate-400",
                        )}
                      >
                        {String(l.status).replace("_", " ")}
                      </span>
                      <span className="text-sm tabular-nums text-slate-300">
                        {formatBaht(l.price)}
                      </span>
                    </div>
                    <Link
                      href={`/listings/${l.id}`}
                      className="mt-2 block truncate font-medium text-slate-100 underline-offset-4 hover:text-sky-300 hover:underline"
                    >
                      {l.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500">
                      Owner {l.ownerId.slice(0, 10)}… · updated{" "}
                      {new Date(l.updatedAt).toLocaleDateString()}
                    </p>
                  </div>

                  {l.status === "PENDING_REVIEW" ? (
                    <div className="flex shrink-0 gap-2">
                      <button
                        onClick={() => {
                          setActionErr(null);
                          approve.mutate(l.id);
                        }}
                        disabled={approve.isPending}
                        className="rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          setActionErr(null);
                          setRejecting(l.id);
                          setReason("");
                        }}
                        className="rounded-full border border-rose-400/40 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.15em] text-rose-300 transition-colors hover:bg-rose-500/10"
                      >
                        Reject
                      </button>
                    </div>
                  ) : null}
                </div>

                {rejecting === l.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (reason.trim()) reject.mutate({ id: l.id, reason: reason.trim() });
                    }}
                    className="mt-4 border-t border-white/10 pt-4"
                  >
                    <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
                      Rejection reason (shown to the agent)
                    </label>
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Photos do not match the described unit."
                      maxLength={1000}
                      autoFocus
                      className="w-full rounded-lg border border-white/10 bg-slate-800/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
                    />
                    <div className="mt-3 flex gap-2">
                      <button
                        type="submit"
                        disabled={reject.isPending || !reason.trim()}
                        className="rounded-full bg-rose-500 px-5 py-2 text-xs font-medium uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                      >
                        {reject.isPending ? "Rejecting…" : "Confirm reject"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejecting(null)}
                        className="rounded-full border border-white/15 px-5 py-2 text-xs uppercase tracking-[0.15em] text-slate-300 transition-colors hover:border-white/30"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>

          {hasNextPage ? (
            <div className="mt-6 flex justify-center">
              <button
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-5 py-2 text-xs uppercase tracking-[0.15em] text-slate-300 transition-colors hover:border-sky-400/50 hover:text-white disabled:opacity-40"
              >
                {isFetchingNextPage ? "Loading…" : "Load more"}
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-sky-400"
      role="status"
      aria-label="Loading"
    />
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/70 px-6 py-10 text-center text-sm text-slate-400">
      {children}
    </div>
  );
}
