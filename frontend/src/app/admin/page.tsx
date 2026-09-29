"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Heart, GitCompare, MessagesSquare, Download } from "lucide-react";
import { adminApi } from "@/lib/api";
import type { AdminStats, TrendGroup, TrendsResponse } from "@/lib/types";
import { formatNumber } from "@/lib/format";

/** ISO timestamps for the last N days (inclusive). */
function rangeForDays(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

const CARD_STYLES = [
  { icon: Search, ring: "ring-sky-400/30", grad: "from-sky-500/20 to-sky-500/0", text: "text-sky-400" },
  { icon: Heart, ring: "ring-rose-400/30", grad: "from-rose-500/20 to-rose-500/0", text: "text-rose-400" },
  { icon: GitCompare, ring: "ring-emerald-400/30", grad: "from-emerald-500/20 to-emerald-500/0", text: "text-emerald-400" },
  { icon: MessagesSquare, ring: "ring-violet-400/30", grad: "from-violet-500/20 to-violet-500/0", text: "text-violet-400" },
];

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

  const cards = stats.data
    ? [
        { label: "Searches", value: stats.data.searches },
        { label: "Favorites", value: stats.data.favorites },
        { label: "Comparisons", value: stats.data.comparisons },
        { label: "Conversations", value: stats.data.conversations },
      ]
    : [];

  return (
    <div>
      <header className="mb-8 flex items-end justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-sky-400">Overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Dashboard</h1>
        </div>
        <button
          type="button"
          onClick={exportStats}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs uppercase tracking-[0.15em] text-slate-300 transition-colors hover:border-sky-400/50 hover:text-white disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? "Exporting…" : "Export search stats"}
        </button>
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
            {cards.map((c, i) => {
              const s = CARD_STYLES[i % CARD_STYLES.length];
              const Icon = s.icon;
              return (
                <div
                  key={c.label}
                  className={cn(
                    "relative overflow-hidden rounded-xl border border-white/10 bg-slate-900/70 p-5 ring-1",
                    s.ring,
                  )}
                >
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-0 bg-gradient-to-br",
                      s.grad,
                    )}
                  />
                  <div className="relative flex items-start justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">
                        {c.label}
                      </p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums text-white">
                        {formatNumber(c.value)}
                      </p>
                    </div>
                    <span className={cn("rounded-lg bg-white/5 p-2", s.text)}>
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BreakdownCard title="Accounts by role" data={stats.data.accountsByRole} />
            <BreakdownCard title="Listings by status" data={stats.data.listingsByStatus} />
          </div>
        </>
      )}

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-slate-400">
            Search trends · last {days}d
          </h2>
          <div className="flex gap-1">
            {(["daily", "weekly", "monthly"] as TrendGroup[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] uppercase tracking-wide transition-colors",
                  group === g
                    ? "bg-sky-500/20 text-white ring-1 ring-sky-400/30"
                    : "border border-white/10 text-slate-400 hover:border-sky-400/40 hover:text-white",
                )}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5">
          {trends.isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner />
            </div>
          ) : trends.error || !trends.data ? (
            <Notice>Could not load trends.</Notice>
          ) : trends.data.buckets.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No data for this range.</p>
          ) : (
            <TrendChart buckets={trends.data.buckets} />
          )}
        </div>
      </section>
    </div>
  );
}

function BreakdownCard({ title, data }: { title: string; data: Record<string, number> }) {
  const entries = Object.entries(data);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5">
      <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">{title}</p>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No data.</p>
      ) : (
        <dl className="mt-4 space-y-3">
          {entries.map(([key, value]) => (
            <div key={key}>
              <div className="flex items-center justify-between text-xs">
                <dt className="uppercase tracking-wide text-slate-400">{key.replace("_", " ")}</dt>
                <dd className="tabular-nums text-slate-200">{formatNumber(value)}</dd>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                  style={{ width: `${(value / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Dependency-free SVG bar chart for the trend buckets (dark theme). */
function TrendChart({ buckets }: { buckets: { bucket: string; count: number }[] }) {
  const W = 720;
  const H = 200;
  const pad = 24;
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const slot = (W - pad * 2) / buckets.length;
  // Cap the visible bar width so a single/few buckets don't balloon to full width.
  const MAX_BAR = 48;
  const barW = Math.min(slot * 0.7, MAX_BAR);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Search trend chart"
    >
      <defs>
        <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="white" strokeOpacity={0.15} />
      {buckets.map((b, i) => {
        const h = ((H - pad * 2) * b.count) / max;
        // Centre the bar within its slot.
        const x = pad + i * slot + (slot - barW) / 2;
        const y = H - pad - h;
        return (
          <g key={b.bucket}>
            <rect x={x} y={y} width={barW} height={h} rx={2} fill="url(#barGrad)">
              <title>
                {new Date(b.bucket).toLocaleDateString()}: {b.count}
              </title>
            </rect>
            <text
              x={x + barW / 2}
              y={y - 6}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {b.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Dark spinner. */
function Spinner() {
  return (
    <span
      className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-sky-400"
      role="status"
      aria-label="Loading"
    />
  );
}

/** Dark empty/error state. */
function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/70 px-6 py-10 text-center text-sm text-slate-400">
      {children}
    </div>
  );
}

function cn(...cls: (string | false | undefined)[]): string {
  return cls.filter(Boolean).join(" ");
}
