"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { comparisonsApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import type { ComparisonListResponse } from "@/lib/types";
import { Badge, Button, Eyebrow, Notice, Spinner, TextInput } from "@/components/ui/atoms";

export default function ComparisonsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const { data, isLoading, error } = useQuery<ComparisonListResponse>({
    queryKey: ["comparisons"],
    enabled: isAuthenticated,
    queryFn: ({ signal }) => comparisonsApi.list(signal),
  });

  const create = useMutation({
    mutationFn: () => comparisonsApi.create(name.trim()),
    onSuccess: (created) => {
      setName("");
      setErr(null);
      queryClient.invalidateQueries({ queryKey: ["comparisons"] });
      router.push(`/comparisons/${created.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) {
        setErr(t("cmp.maxLists"));
      } else {
        setErr(t("cmp.createError"));
      }
    },
  });

  if (authLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!isAuthenticated) return null;

  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{t("cmp.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{t("cmp.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("cmp.subtitle")}
        </p>
      </header>

      {/* Create */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate();
        }}
        className="mb-10 flex items-end gap-3"
      >
        <div className="flex-1">
          <label className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
            {t("cmp.newName")}
          </label>
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("cmp.namePlaceholder")}
            maxLength={100}
          />
        </div>
        <Button type="submit" disabled={create.isPending || !name.trim()}>
          {create.isPending ? "Creating…" : "Create"}
        </Button>
      </form>
      {err ? <p className="-mt-6 mb-6 text-xs text-red-600">{err}</p> : null}

      {/* List */}
      {error ? (
        <Notice>{t("cmp.error")}</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <Notice>{t("cmp.empty")}</Notice>
      ) : (
        <ul className="divide-y divide-black/10 border-y border-border">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/comparisons/${c.id}`}
                className="flex items-center justify-between py-4 transition-colors hover:bg-muted/50"
              >
                <div>
                  <p className="text-base">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("cmp.created")} {new Date(c.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Badge>
                  {c.memberCount} / 4
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
