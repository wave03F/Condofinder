"use client";

import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import type { AccountStatus, AdminAccountsQuery, UserRole } from "@/lib/types";
import {
  Badge,
  Button,
  Eyebrow,
  GhostButton,
  Notice,
  Select,
  Spinner,
  TextInput,
} from "@/components/ui/atoms";

const ROLES: UserRole[] = ["USER", "AGENT", "ADMIN"];
const STATUSES: AccountStatus[] = ["ACTIVE", "SUSPENDED", "DELETED"];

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
        <Eyebrow>Manage</Eyebrow>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Accounts</h1>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-black/50">
            Email
          </label>
          <TextInput
            value={form.email ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value || undefined }))}
            placeholder="substring…"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-black/50">
            Role
          </label>
          <Select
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
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-black/50">
            Status
          </label>
          <Select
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
          </Select>
        </div>
        <div className="flex items-end">
          <Button onClick={() => setFilters(form)} className="w-full">
            Filter
          </Button>
        </div>
      </div>

      {actionErr ? <Notice className="mb-4 text-red-600">{actionErr}</Notice> : null}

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
          <p className="mb-3 text-xs uppercase tracking-[0.15em] text-black/40">{total} accounts</p>
          <div className="overflow-x-auto border border-black/10">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 bg-black/[0.02] text-left text-[11px] uppercase tracking-[0.15em] text-black/40">
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-black/5">
                    <td className="px-4 py-3">{a.email}</td>
                    <td className="px-4 py-3">
                      <Select
                        value={a.role}
                        onChange={(e) => {
                          setActionErr(null);
                          changeRole.mutate({ id: a.id, role: e.target.value as UserRole });
                        }}
                        className="w-24 border-b-0"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          a.status === "ACTIVE"
                            ? "border-green-500 text-green-700"
                            : a.status === "SUSPENDED"
                              ? "border-red-400 text-red-600"
                              : "border-black/15 text-black/40"
                        }
                      >
                        {a.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-black/50">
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
                          className="text-[11px] uppercase tracking-wide text-green-700 underline underline-offset-4"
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
                          className="text-[11px] uppercase tracking-wide text-red-600 underline underline-offset-4"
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
