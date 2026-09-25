"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import type { AdminStats, TrendGroup, TrendsResponse } from "@/lib/types";
import { Eyebrow, GhostButton, Notice, Spinner } from "@/components/ui/atoms";
import { formatNumber } from "@/lib/format";

/** ISO timestamps for the last N days (inclusive). */
function rangeForDays(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export default function AdminDashboardPage() {
  const [group, setGroup] = useState<TrendGroup>("daily");
  const [days] = useState(30);
  const range = useMemo(() => rangeForDays(days), [days]);

  const stats = useQuery<AdminStats>({
    queryKey: ["admin-stats"],
    queryFn: ({ signal }) => adminApi.stats({}, signal),
  });

  const trends = useQuery<TrendsResponse>({
    queryKey: ["admin-trends", range, group],
    queryFn: ({ signal }) => adminApi.trends({ ...range, group }, signal),
  });

  const [exporting, setExporting] = useState(false);
  const exportStats = async () => {
    setExporting(true);
    try {
      const data = await adminApi.exportSearchStats({});
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `search-stats-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <header className="mb-8 flex items-end justify-between">
        <div>
          <Eyebrow>Overview</Eyebrow>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Dashboard</h1>
        </div>
        <GhostButton onClick={exportStats} disabled={exporting}>
          {exporting ? "Exporting…" : "Export search stats"}
        </GhostButton>
      </header>

      {stats.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : stats.error || !stats.data ? (
        <Notice>Could not load statistics.</Notice>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Searches" value={stats.data.searches} />
            <StatCard label="Favorites" value={stats.data.favorites} />
            <StatCard label="Comparisons" value={stats.data.comparisons} />
            <StatCard label="Conversations" value={stats.data.conversations} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BreakdownCard title="Accounts by role" data={stats.data.accountsByRole} />
            <BreakdownCard title="Listings by status" data={stats.data.listingsByStatus} />
          </div>
        </>
      )}

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-black/60">
            Search trends · last {days}d
          </h2>
          <div className="flex gap-1">
            {(["daily", "weekly", "monthly"] as TrendGroup[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={`rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors ${
                  group === g
                    ? "bg-black text-white"
                    : "border border-black/15 text-black/50 hover:border-black"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-black/10 p-5">
          {trends.isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner />
            </div>
          ) : trends.error || !trends.data ? (
            <Notice>Could not load trends.</Notice>
          ) : trends.data.buckets.length === 0 ? (
            <p className="py-12 text-center text-sm text-black/40">No data for this range.</p>
          ) : (
            <TrendChart buckets={trends.data.buckets} />
          )}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-black/10 p-5">
      <p className="text-[11px] uppercase tracking-[0.15em] text-black/40">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{formatNumber(value)}</p>
    </div>
  );
}

function BreakdownCard({ title, data }: { title: string; data: Record<string, number> }) {
  const entries = Object.entries(data);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <div className="border border-black/10 p-5">
      <p className="text-[11px] uppercase tracking-[0.15em] text-black/40">{title}</p>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-black/40">No data.</p>
      ) : (
        <dl className="mt-4 space-y-3">
          {entries.map(([key, value]) => (
            <div key={key}>
              <div className="flex items-center justify-between text-xs">
                <dt className="uppercase tracking-wide text-black/50">{key.replace("_", " ")}</dt>
                <dd className="tabular-nums text-black/70">{formatNumber(value)}</dd>
              </div>
              <div className="mt-1 h-1.5 w-full bg-black/5">
                <div className="h-full bg-black" style={{ width: `${(value / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Dependency-free SVG bar chart for the trend buckets. */
function TrendChart({ buckets }: { buckets: { bucket: string; count: number }[] }) {
  const W = 720;
  const H = 200;
  const pad = 24;
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const barW = (W - pad * 2) / buckets.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Search trend chart"
    >
      <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="black" strokeOpacity={0.15} />
      {buckets.map((b, i) => {
        const h = ((H - pad * 2) * b.count) / max;
        const x = pad + i * barW;
        const y = H - pad - h;
        return (
          <rect
            key={b.bucket}
            x={x + barW * 0.15}
            y={y}
            width={barW * 0.7}
            height={h}
            fill="black"
            fillOpacity={0.8}
          >
            <title>
              {new Date(b.bucket).toLocaleDateString()}: {b.count}
            </title>
          </rect>
        );
      })}
    </svg>
  );
}
