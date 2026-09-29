"use client";

import { useQuery } from "@tanstack/react-query";
import { systemApi } from "@/lib/api";
import type { SystemInfo } from "@/lib/types";
import { Badge, Eyebrow, Notice, Spinner } from "@/components/ui/atoms";
import { useLocale } from "@/lib/locale-context";

export default function SystemPage() {
  const { t } = useLocale();
  const { data, error, isLoading } = useQuery<SystemInfo>({
    queryKey: ["system-info"],
    queryFn: ({ signal }) => systemApi.info(signal),
    staleTime: 5 * 60_000,
  });

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{t("system.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-foreground">{t("system.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("system.hint")}
        </p>
      </header>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      ) : error || !data ? (
        <Notice>{t("system.error")}</Notice>
      ) : (
        <div className="space-y-10">
          <section className="flex items-center justify-between border-b border-border pb-4">
            <Eyebrow>{t("system.apiVersion")}</Eyebrow>
            <Badge>{data.apiVersion}</Badge>
          </section>

          <section>
            <Eyebrow>{t("system.dataRetention")}</Eyebrow>
            <dl className="mt-3 divide-y divide-black/5 border-y border-border">
              <RetentionRow label={t("system.searchLogs")} days={data.retention.searchLogDays} unit={t("system.days")} />
              <RetentionRow label={t("system.chatMessages")} days={data.retention.chatMessageDays} unit={t("system.days")} />
              <RetentionRow label={t("system.operationalLogs")} days={data.retention.operationalLogDays} unit={t("system.days")} />
              <RetentionRow label={t("system.ipAddresses")} days={data.retention.ipAddressDays} unit={t("system.days")} />
              <RetentionRow label={t("system.accountDeletion")} days={data.retention.accountDeletionDays} unit={t("system.days")} />
            </dl>
          </section>

          <section>
            <Eyebrow>{t("system.serviceLevel")}</Eyebrow>
            <div className="mt-3 border border-border p-4">
              <div className="flex items-center gap-2">
                <Badge>{data.sla.hasSla ? t("system.sla") : t("system.noSla")}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{data.sla.note}</p>
            </div>
          </section>

          <section>
            <Eyebrow>{t("system.outOfScope")}</Eyebrow>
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
            <Eyebrow>{t("system.valueScore")}</Eyebrow>
            <div className="mt-3 border border-border p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t("system.formulaVersion")}</span>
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

function RetentionRow({ label, days, unit }: { label: string; days: number; unit: string }) {
  return (
    <div className="flex items-center justify-between py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm tabular-nums text-foreground">{days} {unit}</dd>
    </div>
  );
}
