"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Heart, GitCompare, MessagesSquare, Download, Building2, Users2 } from "lucide-react";
import { adminApi } from "@/lib/api";
import type { AdminStats, TrendGroup, TrendsResponse } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-context";
import { formatNumber } from "@/lib/format";

function rangeForDays(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

const CARD_STYLES = [
  { icon: Search, tint: "bg-sky-50 text-sky-600" },
  { icon: Heart, tint: "bg-rose-50 text-rose-600" },
  { icon: GitCompare, tint: "bg-emerald-50 text-emerald-600" },
  { icon: MessagesSquare, tint: "bg-violet-50 text-violet-600" },
];

// Palette for donut slices (role / status).
const DONUT_COLORS = ["#0ea5e9", "#8b5cf6", "#10b981", "#f59e0b", "#f43f5e", "#94a3b8"];

export default function AdminDashboardPage() {
  const [group, setGroup] = useState<TrendGroup>("daily");
  const [days] = useState(30);
  const range = useMemo(() => rangeForDays(days), [days]);
  const { t } = useLocale();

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
        { label: t("admin.searches"), value: s.searches },
        { label: t("admin.favorites"), value: s.favorites },
        { label: t("admin.comparisons"), value: s.comparisons },
        { label: t("admin.conversations"), value: s.conversations },
      ]
    : [];

  const listingTotals = s ? Object.values(s.listingsByStatus).reduce((a, b) => a + b, 0) : 0;
  const approved = s?.listingsByStatus?.APPROVED ?? 0;
  const approvedPct = listingTotals > 0 ? Math.round((approved / listingTotals) * 100) : 0;

  return (
    <div>
      <header className="mb-8 flex items-end justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-sky-600">{t("admin.overview")}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{t("admin.dashboard")}</h1>
        </div>
        <button
          type="button"
          onClick={exportStats}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs uppercase tracking-[0.15em] text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? t("admin.exporting") : t("admin.exportStats")}
        </button>
      </header>

      {stats.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : stats.error || !s ? (
        <Notice>{t("admin.statsError")}</Notice>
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
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">{c.label}</p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">
                        {formatNumber(c.value)}
                      </p>
                    </div>
                    <span className={cn("rounded-lg p-2", st.tint)}>
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Middle row: donuts + progress ring */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <DonutCard
              title={t("admin.accountsByRole")}
              icon={<Users2 className="h-4 w-4 text-sky-600" />}
              data={s.accountsByRole}
            />
            <DonutCard
              title={t("admin.listingsByStatus")}
              icon={<Building2 className="h-4 w-4 text-violet-600" />}
              data={s.listingsByStatus}
            />
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">
                {t("admin.approvedListings")}
              </p>
              <div className="mt-4 flex flex-col items-center">
                <ProgressRing pct={approvedPct} />
                <p className="mt-3 text-sm text-slate-600">
                  {formatNumber(approved)} / {formatNumber(listingTotals)} {t("admin.approved")}
                </p>
              </div>
            </div>
          </div>

          {/* Trend chart */}
          <section className="mt-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-slate-500">
                  {t("admin.searchTrends").replace("{days}", String(days))}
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
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-900",
                      )}
                    >
                      {t(`admin.${g}`)}
                    </button>
                  ))}
                </div>
              </div>
              {trends.isLoading ? (
                <div className="flex justify-center py-12">
                  <Spinner />
                </div>
              ) : trends.error || !trends.data ? (
                <Notice>{t("admin.trendsError")}</Notice>
              ) : trends.data.buckets.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">{t("admin.noRangeData")}</p>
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
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-slate-50 p-1.5">{icon}</span>
        <p className="text-[11px] uppercase tracking-[0.15em] text-slate-400">{title}</p>
      </div>
      {total === 0 ? (
        <p className="mt-6 text-sm text-slate-400">No data.</p>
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
                  <span className="uppercase tracking-wide text-slate-500">
                    {key.replace(/_/g, " ")}
                  </span>
                </span>
                <span className="tabular-nums text-slate-700">{formatNumber(value)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Donut({ entries, total }: { entries: [string, number][]; total: number }) {
  const size = 112;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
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
        className="fill-slate-900 text-lg font-semibold"
      >
        {formatNumber(total)}
      </text>
    </svg>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const size = 128;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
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
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-slate-900 text-2xl font-bold"
      >
        {pct}%
      </text>
    </svg>
  );
}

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
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#e2e8f0" />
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
