"use client";

import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import type { AccountStatus, AdminAccountsQuery, UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-context";

const ROLES: UserRole[] = ["USER", "AGENT", "ADMIN"];
const STATUSES: AccountStatus[] = ["ACTIVE", "SUSPENDED", "DELETED"];

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none";

export default function AdminAccountsPage() {
  const queryClient = useQueryClient();
  const { t } = useLocale();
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
    onError: () => setActionErr(t("admin.suspendError")),
  });
  const restore = useMutation({
    mutationFn: (id: string) => adminApi.restore(id),
    onSuccess: invalidate,
    onError: () => setActionErr(t("admin.restoreError")),
  });
  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) => adminApi.changeRole(id, role),
    onSuccess: invalidate,
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409)
        setActionErr(t("admin.lastAdminError"));
      else setActionErr(t("admin.changeRoleError"));
    },
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <div>
      <header className="mb-6">
        <p className="text-[11px] uppercase tracking-[0.2em] text-sky-600">{t("admin.manage")}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{t("admin.accounts")}</h1>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <label htmlFor="acc-email" className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
            {t("admin.email")}
          </label>
          <input
            id="acc-email"
            className={inputCls}
            value={form.email ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value || undefined }))}
            placeholder={t("admin.emailSubstring")}
          />
        </div>
        <div>
          <label htmlFor="acc-role" className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
            {t("admin.role")}
          </label>
          <select
            id="acc-role"
            className={inputCls}
            value={form.role ?? ""}
            onChange={(e) =>
              setForm((f) => ({ ...f, role: (e.target.value || undefined) as UserRole }))
            }
          >
            <option value="">{t("admin.any")}</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="acc-status" className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-slate-400">
            {t("admin.status")}
          </label>
          <select
            id="acc-status"
            className={inputCls}
            value={form.status ?? ""}
            onChange={(e) =>
              setForm((f) => ({ ...f, status: (e.target.value || undefined) as AccountStatus }))
            }
          >
            <option value="">{t("admin.any")}</option>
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
            className="w-full rounded-lg bg-gradient-to-r from-slate-800 to-slate-900 px-4 py-2 text-xs font-medium uppercase tracking-[0.15em] text-white transition-opacity hover:opacity-90"
          >
            {t("admin.filter")}
          </button>
        </div>
      </div>

      {actionErr ? (
        <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-600/10 px-4 py-3 text-sm text-rose-700">
          {actionErr}
        </div>
      ) : null}

      {error ? (
        <Notice>{t("admin.accountsLoadError")}</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <Notice>{t("admin.noAccounts")}</Notice>
      ) : (
        <>
          <p className="mb-3 text-xs uppercase tracking-[0.15em] text-slate-400">{total} {t("admin.accountsCount")}</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-[0.15em] text-slate-400">
                  <th className="px-4 py-3">{t("admin.email")}</th>
                  <th className="px-4 py-3">{t("admin.role")}</th>
                  <th className="px-4 py-3">{t("admin.status")}</th>
                  <th className="px-4 py-3">{t("admin.created")}</th>
                  <th className="px-4 py-3 text-right">{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-800">{a.email}</td>
                    <td className="px-4 py-3">
                      <select
                        value={a.role}
                        onChange={(e) => {
                          setActionErr(null);
                          changeRole.mutate({ id: a.id, role: e.target.value as UserRole });
                        }}
                        className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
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
                          className="text-[11px] uppercase tracking-wide text-emerald-600 underline underline-offset-4 hover:text-emerald-700"
                        >
                          {t("admin.restore")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActionErr(null);
                            suspend.mutate(a.id);
                          }}
                          className="text-[11px] uppercase tracking-wide text-rose-600 underline underline-offset-4 hover:text-rose-700"
                        >
                          {t("admin.suspend")}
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
                {isFetchingNextPage ? t("admin.loading") : t("admin.loadMore")}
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
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "SUSPENDED"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-slate-200 bg-slate-50 text-slate-400";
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

function GhostButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: React.ReactNode }) {
  return (
    <button
      className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 px-5 py-2 text-xs uppercase tracking-[0.15em] text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
      {...props}
    >
      {children}
    </button>
  );
}
