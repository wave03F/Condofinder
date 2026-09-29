"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Heart, GitCompare, MessagesSquare, Download, Building2, Users2 } from "lucide-react";
import { adminApi } from "@/lib/api";
import type { AdminStats, TrendGroup, TrendsResponse } from "@/lib/types";
import { formatNumber } from "@/lib/format";

function rangeForDays(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function cn(...cls: (string | false | undefined)[]): string {
  return cls.filter(Boolean).join(" ");
}

const CARD_STYLES = [
  { icon: Search, ring: "ring-sky-400/30", grad: "from-sky-500/20 to-sky-500/0", text: "text-sky-400" },
  { icon: Heart, ring: "ring-rose-400/30", grad: "from-rose-500/20 to-rose-500/0", text: "text-rose-400" },
  { icon: GitCompare, ring: "ring-emerald-400/30", grad: "from-emerald-500/20 to-emerald-500/0", text: "text-emerald-400" },
  { icon: MessagesSquare, ring: "ring-violet-400/30", grad: "from-violet-500/20 to-violet-500/0", text: "text-violet-400" },
];

// Palette for donut slices (role / status).
const DONUT_COLORS = ["#38bdf8", "#8b5cf6", "#34d399", "#f59e0b", "#fb7185", "#64748b"];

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

  const s = stats.data;
  const cards = s
    ? [
        { label: "Searches", value: s.searches },
        { label: "Favorites", value: s.favorites },
        { label: "Comparisons", value: s.comparisons },
        { label: "Conversations", value: s.conversations },
      ]
    : [];

  // % of listings that are APPROVED (for the progress ring).
  const listingTotals = s ? Object.values(s.listingsByStatus).reduce((a, b) => a + b, 0) : 0;
  const approved = s?.listingsByStatus?.APPROVED ?? 0;
  const approvedPct = listingTotals > 0 ? Math.round((approved / listingTotals) * 100) : 0;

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
      ) : stats.error || !s ? (
        <Notice>Could not load statistics.</Notice>
      ) : (
        <>
          {/* Top row: stat cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {cards.map((c, i) => {
              const st = CARD_STYLES[i % CARD_STYLES.length];
              const Icon = st.icon;
              return (
                <div
                  key={c.label}
                  className={cn(
                    "relative overflow-hidden rounded-xl border border-white/10 bg-slate-900/70 p-5 ring-1",
                    st.ring,
                  )}
                >
                  <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-br", st.grad)} />
                  <div className="relative flex items-start justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">{c.label}</p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums text-white">
                        {formatNumber(c.value)}
                      </p>
                    </div>
                    <span className={cn("rounded-lg bg-white/5 p-2", st.text)}>
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Middle row: donuts + progress ring (AdminCN-style grid) */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <DonutCard
              title="Accounts by role"
              icon={<Users2 className="h-4 w-4 text-sky-400" />}
              data={s.accountsByRole}
            />
            <DonutCard
              title="Listings by status"
              icon={<Building2 className="h-4 w-4 text-violet-400" />}
              data={s.listingsByStatus}
            />
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5">
              <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">
                Approved listings
              </p>
              <div className="mt-4 flex flex-col items-center">
                <ProgressRing pct={approvedPct} />
                <p className="mt-3 text-sm text-slate-300">
                  {formatNumber(approved)} / {formatNumber(listingTotals)} approved
                </p>
              </div>
            </div>
          </div>

          {/* Trend chart */}
          <section className="mt-6">
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5">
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
        </>
      )}
    </div>
  );
}

/** Card with a donut chart + legend for a category breakdown. */
function DonutCard({
  title,
  icon,
  data,
}: {
  title: string;
  icon: React.ReactNode;
  data: Record<string, number>;
}) {
  const entries = Object.entries(data).filter(([, v]) => v > 0);
  const total = entries.reduce((a, [, v]) => a + v, 0);

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5">
      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-white/5 p-1.5">{icon}</span>
        <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">{title}</p>
      </div>
      {total === 0 ? (
        <p className="mt-6 text-sm text-slate-500">No data.</p>
      ) : (
        <div className="mt-4 flex items-center gap-5">
          <Donut entries={entries} total={total} />
          <ul className="flex-1 space-y-2">
            {entries.map(([key, value], i) => (
              <li key={key} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }}
                  />
                  <span className="uppercase tracking-wide text-slate-400">
                    {key.replace(/_/g, " ")}
                  </span>
                </span>
                <span className="tabular-nums text-slate-200">{formatNumber(value)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** SVG donut chart (dependency-free). */
function Donut({ entries, total }: { entries: [string, number][]; total: number }) {
  const size = 112;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {entries.map(([key, value], i) => {
          const frac = value / total;
          const dash = frac * c;
          const seg = (
            <circle
              key={key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-offset}
            />
          );
          offset += dash;
          return seg;
        })}
      </g>
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-white text-lg font-semibold"
      >
        {formatNumber(total)}
      </text>
    </svg>
  );
}

/** SVG progress ring showing a percentage (AdminCN "revenue goal" style). */
function ProgressRing({ pct }: { pct: number }) {
  const size = 128;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
        />
      </g>
      <defs>
        <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-white text-2xl font-bold"
      >
        {pct}%
      </text>
    </svg>
  );
}

/** Dependency-free SVG bar chart for the trend buckets (dark theme). */
function TrendChart({ buckets }: { buckets: { bucket: string; count: number }[] }) {
  const W = 720;
  const H = 200;
  const pad = 24;
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const slot = (W - pad * 2) / buckets.length;
  const MAX_BAR = 48;
  const barW = Math.min(slot * 0.7, MAX_BAR);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Search trend chart">
      <defs>
        <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="white" strokeOpacity={0.15} />
      {buckets.map((b, i) => {
        const h = ((H - pad * 2) * b.count) / max;
        const x = pad + i * slot + (slot - barW) / 2;
        const y = H - pad - h;
        return (
          <g key={b.bucket}>
            <rect x={x} y={y} width={barW} height={h} rx={2} fill="url(#barGrad)">
              <title>
                {new Date(b.bucket).toLocaleDateString()}: {b.count}
              </title>
            </rect>
            <text x={x + barW / 2} y={y - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
              {b.count}
            </text>
          </g>
        );
      })}
    </svg>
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
