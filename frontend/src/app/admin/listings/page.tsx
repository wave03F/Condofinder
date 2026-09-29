"use client";

import { useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import type { AdminListingsQuery, ListingStatus } from "@/lib/types";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-context";
import { formatBaht } from "@/lib/format";

const STATUSES: ListingStatus[] = ["DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED", "ARCHIVED"];

const STATUS_TONE: Record<string, string> = {
  DRAFT: "border-slate-200 bg-slate-50 text-slate-400",
  PENDING_REVIEW: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
  ARCHIVED: "border-slate-200 bg-slate-50 text-slate-400",
};

export default function AdminListingsPage() {
  const queryClient = useQueryClient();
  const { t } = useLocale();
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
    onError: () => setActionErr(t("admin.approveError")),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.reject(id, reason),
    onSuccess: () => {
      setRejecting(null);
      setReason("");
      invalidate();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) setActionErr(t("admin.rejectReasonRequired"));
      else setActionErr(t("admin.rejectError"));
    },
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <div>
      <header className="mb-6">
        <p className="text-[11px] uppercase tracking-[0.2em] text-sky-600">{t("admin.moderate")}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{t("admin.listingQueue")}</h1>
      </header>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilters({})}
          className={cn(
            "rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors",
            !filters.status
              ? "bg-slate-900 text-white"
              : "border border-slate-200 text-slate-400 hover:border-slate-400 hover:text-slate-900",
          )}
        >
          {t("admin.all")}
        </button>
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilters({ status: s })}
            className={cn(
              "rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors",
              filters.status === s
                ? "bg-slate-900 text-white"
                : "border border-slate-200 text-slate-400 hover:border-slate-400 hover:text-slate-900",
            )}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      {actionErr ? (
        <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-600/10 px-4 py-3 text-sm text-rose-700">
          {actionErr}
        </div>
      ) : null}

      {error ? (
        <Notice>{t("admin.listingsLoadError")}</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <Notice>{t("admin.noListingsQueue")}</Notice>
      ) : (
        <>
          <p className="mb-3 text-xs uppercase tracking-[0.15em] text-slate-400">{total} {t("admin.listingsCount")}</p>
          <ul className="space-y-3">
            {rows.map((l) => (
              <li
                key={l.id}
                className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs uppercase tracking-wide",
                          STATUS_TONE[l.status] ?? "border-slate-200 text-slate-400",
                        )}
                      >
                        {String(l.status).replace("_", " ")}
                      </span>
                      <span className="text-sm tabular-nums text-slate-700">
                        {formatBaht(l.price)}
                      </span>
                    </div>
                    <Link
                      href={`/listings/${l.id}`}
                      className="mt-2 block truncate font-medium text-slate-900 underline-offset-4 hover:text-sky-300 hover:underline"
                    >
                      {l.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-400">
                      {t("admin.owner")} {l.ownerId.slice(0, 10)}… · {t("admin.updated")}{" "}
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
                        className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.15em] text-slate-900 transition-opacity hover:opacity-90 disabled:opacity-40"
                      >
                        {t("admin.approve")}
                      </button>
                      <button
                        onClick={() => {
                          setActionErr(null);
                          setRejecting(l.id);
                          setReason("");
                        }}
                        className="rounded-full border border-rose-300 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.15em] text-rose-700 transition-colors hover:bg-rose-600/10"
                      >
                        {t("admin.reject")}
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          {hasNextPage ? (
            <div className="mt-6 flex justify-center">
              <button
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 px-5 py-2 text-xs uppercase tracking-[0.15em] text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:opacity-40"
              >
                {isFetchingNextPage ? "Loading…" : "Load more"}
              </button>
            </div>
          ) : null}
        </>
      )}

      {/* Reject confirmation modal */}
      <Dialog
        open={rejecting !== null}
        onClose={() => {
          if (!reject.isPending) setRejecting(null);
        }}
        title={t("admin.rejectTitle")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (rejecting && reason.trim()) reject.mutate({ id: rejecting, reason: reason.trim() });
          }}
          className="mt-3"
        >
          <label
            htmlFor="reject-reason"
            className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400"
          >
            {t("admin.rejectReasonLabel")}
          </label>
          <input
            id="reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("admin.rejectPlaceholder")}
            maxLength={1000}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={reject.isPending || !reason.trim()}
              className="rounded-full bg-rose-600 px-5 py-2 text-xs font-medium uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {reject.isPending ? t("admin.rejecting") : t("admin.confirmReject")}
            </button>
            <button
              type="button"
              onClick={() => setRejecting(null)}
              disabled={reject.isPending}
              className="rounded-full border border-slate-200 px-5 py-2 text-xs uppercase tracking-[0.15em] text-slate-700 transition-colors hover:border-slate-400 disabled:opacity-40"
            >
              {t("admin.cancel")}
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900"
      role="status"
      aria-label="Loading"
    />
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-400">
      {children}
    </div>
  );
}
