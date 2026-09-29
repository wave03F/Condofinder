"use client";

import { useQuery } from "@tanstack/react-query";
import { systemApi } from "@/lib/api";
import type { SystemInfo } from "@/lib/types";
import { Badge, Eyebrow, Notice, Spinner } from "@/components/ui/atoms";

export default function SystemPage() {
  const { data, error, isLoading } = useQuery<SystemInfo>({
    queryKey: ["system-info"],
    queryFn: ({ signal }) => systemApi.info(signal),
    staleTime: 5 * 60_000,
  });

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>System</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight">Information &amp; policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Version, data-retention policy, SLA disclaimer, out-of-scope capabilities,
          and the deterministic Value Score definition.
        </p>
      </header>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      ) : error || !data ? (
        <Notice>Could not load system information.</Notice>
      ) : (
        <div className="space-y-10">
          <section className="flex items-center justify-between border-b border-border pb-4">
            <Eyebrow>API version</Eyebrow>
            <Badge>{data.apiVersion}</Badge>
          </section>

          <section>
            <Eyebrow>Data retention</Eyebrow>
            <dl className="mt-3 divide-y divide-black/5 border-y border-border">
              <RetentionRow label="Search logs" days={data.retention.searchLogDays} />
              <RetentionRow label="Chat messages" days={data.retention.chatMessageDays} />
              <RetentionRow label="Operational logs" days={data.retention.operationalLogDays} />
              <RetentionRow label="IP addresses" days={data.retention.ipAddressDays} />
              <RetentionRow label="Account deletion grace" days={data.retention.accountDeletionDays} />
            </dl>
          </section>

          <section>
            <Eyebrow>Service level</Eyebrow>
            <div className="mt-3 border border-border p-4">
              <div className="flex items-center gap-2">
                <Badge>{data.sla.hasSla ? "SLA" : "No SLA"}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{data.sla.note}</p>
            </div>
          </section>

          <section>
            <Eyebrow>Out of scope</Eyebrow>
            <div className="mt-3 flex flex-wrap gap-2">
              {data.outOfScope.map((cap) => (
                <Badge key={cap} className="border-border text-muted-foreground">
                  {cap}
                </Badge>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              This version is deterministic — no AI/LLM parsing or recommendations.
            </p>
          </section>

          <section>
            <Eyebrow>Value score</Eyebrow>
            <div className="mt-3 border border-border p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Formula version</span>
                <Badge>{data.valueScore.formulaVersion}</Badge>
              </div>
              {data.valueScore.weights && Object.keys(data.valueScore.weights).length > 0 ? (
                <dl className="mt-4 space-y-2">
                  {Object.entries(data.valueScore.weights).map(([key, weight]) => (
                    <div key={key} className="flex items-center justify-between text-sm">
                      <dt className="text-muted-foreground">{key}</dt>
                      <dd className="tabular-nums">{weight}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function RetentionRow({ label, days }: { label: string; days: number }) {
  return (
    <div className="flex items-center justify-between py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm tabular-nums text-foreground">{days} days</dd>
    </div>
  );
}
