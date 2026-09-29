"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { agentApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import type { ListingStatus, MyListingsResponse } from "@/lib/types";
import { Badge, Button, Eyebrow, Notice, Spinner } from "@/components/ui/atoms";
import { formatBaht } from "@/lib/format";

const STATUS_TONE: Record<string, string> = {
  DRAFT: "border-border text-muted-foreground",
  PENDING_REVIEW: "border-amber-400 text-amber-700",
  APPROVED: "border-green-500 text-green-700",
  REJECTED: "border-red-400 text-red-600",
  ARCHIVED: "border-border text-muted-foreground",
};

function StatusBadge({ status }: { status: ListingStatus }) {
  return (
    <Badge className={STATUS_TONE[status] ?? "border-border text-muted-foreground"}>
      {String(status).replace("_", " ")}
    </Badge>
  );
}

export default function AgentListingsPage() {
  const router = useRouter();
  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const { t } = useLocale();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const { data, isLoading, error } = useQuery<MyListingsResponse>({
    queryKey: ["my-listings"],
    enabled: isAuthenticated,
    queryFn: ({ signal }) => agentApi.listMine(signal),
  });

  if (authLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!isAuthenticated) return null;

  const isAgent = !user?.role || user.role === "AGENT";
  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <Eyebrow>{t("agent.eyebrow")}</Eyebrow>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("agent.myListings")}</h1>
        </div>
        <Link href="/agent/listings/new">
          <Button>{t("agent.newListing")}</Button>
        </Link>
      </header>

      {!isAgent ? (
        <Notice>{t("agent.notAgent")}</Notice>
      ) : error ? (
        <Notice tone="error">{t("agent.loadError")}</Notice>
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <Notice>{t("agent.empty")}</Notice>
      ) : (
        <ul className="divide-y divide-black/10 border-y border-border">
          {items.map((l) => (
            <li key={l.id}>
              <Link
                href={`/agent/listings/${l.id}/edit`}
                className="flex items-center justify-between gap-4 py-4 transition-colors hover:bg-muted/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-base">{l.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {l.projectName} · {l.district ?? "—"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <span className="text-sm tabular-nums text-foreground/70">{formatBaht(l.price)}</span>
                  <StatusBadge status={l.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
