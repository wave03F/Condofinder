"use client";

import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import type { AccountStatus, AdminAccountsQuery, UserRole } from "@/lib/types";

const ROLES: UserRole[] = ["USER", "AGENT", "ADMIN"];
const STATUSES: AccountStatus[] = ["ACTIVE", "SUSPENDED", "DELETED"];

const inputCls =
  "w-full rounded-lg border border-white/10 bg-slate-800/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none";

function cn(...cls: (string | false | undefined)[]): string {
  return cls.filter(Boolean).join(" ");
}

export default function AdminAccountsPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AdminAccountsQuery>({});
  const [form, setForm] = useState<AdminAccountsQuery>({});
  const [actionErr, setActionErr] = useState<string | null>(null);

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["admin-accounts", filters],
      queryFn: ({ pageParam, signal }) =>
        adminApi.listAccounts({ ...filters, cursor: pageParam, pageSize: 25 }, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });

  const suspend = useMutation({
    mutationFn: (id: string) => adminApi.suspend(id),
    onSuccess: invalidate,
    onError: () => setActionErr("Could not suspend account."),
  });
  const restore = useMutation({
    mutationFn: (id: string) => adminApi.restore(id),
    onSuccess: invalidate,
    onError: () => setActionErr("Could not restore account."),
  });
  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) => adminApi.changeRole(id, role),
    onSuccess: invalidate,
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409)
        setActionErr("Cannot demote the last remaining admin.");
      else setActionErr("Could not change role.");
    },
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <div>
      <header className="mb-6">
        <p className="text-[11px] uppercase tracking-[0.2em] text-sky-400">Manage</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Accounts</h1>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
            Email
          </label>
          <input
            className={inputCls}
            value={form.email ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value || undefined }))}
            placeholder="substring…"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
            Role
          </label>
          <select
            className={inputCls}
            value={form.role ?? ""}
            onChange={(e) =>
              setForm((f) => ({ ...f, role: (e.target.value || undefined) as UserRole }))
            }
          >
            <option value="">Any</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
            Status
          </label>
          <select
            className={inputCls}
            value={form.status ?? ""}
            onChange={(e) =>
              setForm((f) => ({ ...f, status: (e.target.value || undefined) as AccountStatus }))
            }
          >
            <option value="">Any</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            onClick={() => setFilters(form)}
            className="w-full rounded-lg bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-medium uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-90"
          >
            Filter
          </button>
        </div>
      </div>

      {actionErr ? (
        <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {actionErr}
        </div>
      ) : null}

      {error ? (
        <Notice>Could not load accounts.</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <Notice>No accounts match these filters.</Notice>
      ) : (
        <>
          <p className="mb-3 text-xs uppercase tracking-[0.15em] text-slate-500">{total} accounts</p>
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-white/5 text-left text-[11px] uppercase tracking-[0.15em] text-slate-400">
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-white/5 hover:bg-white/[0.03]">
                    <td className="px-4 py-3 text-slate-200">{a.email}</td>
                    <td className="px-4 py-3">
                      <select
                        value={a.role}
                        onChange={(e) => {
                          setActionErr(null);
                          changeRole.mutate({ id: a.id, role: e.target.value as UserRole });
                        }}
                        className="w-24 rounded-md border border-white/10 bg-slate-800/60 px-2 py-1 text-sm text-slate-100 focus:border-sky-400/50 focus:outline-none"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-400">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {a.status === "SUSPENDED" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActionErr(null);
                            restore.mutate(a.id);
                          }}
                          className="text-[11px] uppercase tracking-wide text-emerald-400 underline underline-offset-4 hover:text-emerald-300"
                        >
                          Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActionErr(null);
                            suspend.mutate(a.id);
                          }}
                          className="text-[11px] uppercase tracking-wide text-rose-400 underline underline-offset-4 hover:text-rose-300"
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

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

function StatusBadge({ status }: { status: AccountStatus }) {
  const tone =
    status === "ACTIVE"
      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
      : status === "SUSPENDED"
        ? "border-rose-400/40 bg-rose-400/10 text-rose-300"
        : "border-white/15 bg-white/5 text-slate-400";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs uppercase tracking-wide",
        tone,
      )}
    >
      {status}
    </span>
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

function GhostButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: React.ReactNode }) {
  return (
    <button
      className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-5 py-2 text-xs uppercase tracking-[0.15em] text-slate-300 transition-colors hover:border-sky-400/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      {...props}
    >
      {children}
    </button>
  );
}
