"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { comparisonsApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import type { ComparisonDetail, ComparisonMember } from "@/lib/types";
import {
  Badge,
  Button,
  Eyebrow,
  GhostButton,
  Notice,
  Spinner,
  TextInput,
} from "@/components/ui/atoms";
import { formatArea, formatBaht, formatDistance } from "@/lib/format";

export default function ComparisonDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id as string;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLocale();

  const [listingId, setListingId] = useState("");
  const [addErr, setAddErr] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const { data, isLoading, error } = useQuery<ComparisonDetail>({
    queryKey: ["comparison", id],
    enabled: isAuthenticated && !!id,
    queryFn: ({ signal }) => comparisonsApi.byId(id, signal),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["comparison", id] });

  const addMember = useMutation({
    mutationFn: () => comparisonsApi.addMember(id, listingId.trim()),
    onSuccess: () => {
      setListingId("");
      setAddErr(null);
      invalidate();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 404) setAddErr(t("cmp.listingNotFound"));
      else if (e instanceof ApiError && e.status === 422) setAddErr(t("cmp.listFull"));
      else setAddErr(t("cmp.addError"));
    },
  });

  const removeMember = useMutation({
    mutationFn: (memberListingId: string) => comparisonsApi.removeMember(id, memberListingId),
    onSuccess: invalidate,
  });

  if (authLoading || (isAuthenticated && isLoading)) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!isAuthenticated) return null;

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Notice>{t("cmp.unavailable")}</Notice>
        <div className="mt-6 text-center">
          <Link href="/comparisons">
            <GhostButton>{t("cmp.backToLists")}</GhostButton>
          </Link>
        </div>
      </div>
    );
  }

  const members = data.members;
  const available = members.filter(
    (m): m is Extract<ComparisonMember, { available: true }> => m.available,
  );
  const bestScore = available.reduce((max, m) => Math.max(max, m.valueScore.score), 0);

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <Link
        href="/comparisons"
        className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
      >
        {t("cmp.allLists")}
      </Link>

      <header className="mb-8 mt-4">
        <Eyebrow>{t("cmp.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{data.name}</h1>
        <p className="mt-1 text-xs uppercase tracking-[0.15em] text-muted-foreground">
          {members.length} / 4 {t("cmp.listingsCount")}
        </p>
      </header>

      {members.length < 4 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (listingId.trim()) addMember.mutate();
          }}
          className="mb-8 flex items-end gap-3"
        >
          <div className="flex-1">
            <label
              htmlFor="cmp-add-listing"
              className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground"
            >
              {t("cmp.addById")}
            </label>
            <TextInput
              id="cmp-add-listing"
              value={listingId}
              onChange={(e) => setListingId(e.target.value)}
              placeholder={t("cmp.listingIdPlaceholder")}
            />
          </div>
          <Button type="submit" disabled={addMember.isPending || !listingId.trim()}>
            {addMember.isPending ? t("cmp.adding") : t("cmp.add")}
          </Button>
        </form>
      ) : null}
      {addErr ? (
        <p role="alert" aria-live="assertive" className="-mt-6 mb-6 text-xs text-red-600">
          {addErr}
        </p>
      ) : null}

      {members.length === 0 ? (
        <Notice>{t("cmp.emptyMembers")}</Notice>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="w-40 py-3 pr-4 text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
                  {t("cmp.metric")}
                </th>
                {members.map((m) => (
                  <th key={m.listingId} className="px-4 py-3 align-top">
                    {m.available ? (
                      <Link
                        href={`/listings/${m.listingId}`}
                        className="line-clamp-2 font-medium underline-offset-4 hover:underline"
                      >
                        {m.title}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{t("cmp.memberUnavailable")}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeMember.mutate(m.listingId)}
                      className="mt-1 block text-[11px] uppercase tracking-wide text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      {t("cmp.remove")}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="align-top">
              <Row label={t("cmp.valueScore")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>
                    {m.available ? (
                      <span
                        className={
                          m.valueScore.score === bestScore && bestScore > 0
                            ? "inline-flex items-center gap-1 font-semibold text-foreground"
                            : "text-foreground/70"
                        }
                      >
                        {m.valueScore.score.toFixed(2)}
                        {m.valueScore.score === bestScore && bestScore > 0 ? (
                          <Badge className="border-foreground/30">{t("cmp.best")}</Badge>
                        ) : null}
                      </span>
                    ) : (
                      "—"
                    )}
                  </Cell>
                ))}
              </Row>

              <Row label={t("cmp.price")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>{m.available ? formatBaht(m.price) : "—"}</Cell>
                ))}
              </Row>
              <Row label={t("cmp.pricePerSqm")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>
                    {m.available ? formatBaht(Math.round(m.pricePerSqm)) : "—"}
                  </Cell>
                ))}
              </Row>
              <Row label={t("cmp.area")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>{m.available ? formatArea(m.areaSqm) : "—"}</Cell>
                ))}
              </Row>
              <Row label={t("cmp.bedrooms")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>{m.available ? m.bedrooms : "—"}</Cell>
                ))}
              </Row>
              <Row label={t("cmp.bathrooms")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>{m.available ? m.bathrooms : "—"}</Cell>
                ))}
              </Row>
              <Row label={t("cmp.nearestTransit")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>
                    {m.available ? formatDistance(m.transitDistanceM) : "—"}
                  </Cell>
                ))}
              </Row>
              <Row label={t("cmp.amenities")}>
                {members.map((m) => (
                  <Cell key={m.listingId}>
                    {m.available ? (
                      <div className="flex flex-wrap gap-1">
                        {m.amenityCodes.length
                          ? m.amenityCodes.map((code) => <Badge key={code}>{code}</Badge>)
                          : "—"}
                      </div>
                    ) : (
                      "—"
                    )}
                  </Cell>
                ))}
              </Row>

              <Row label={t("cmp.priceValue")}>
                {members.map((m) => (
                  <SubScoreCell key={m.listingId} member={m} part="priceValue" />
                ))}
              </Row>
              <Row label={t("cmp.transitScore")}>
                {members.map((m) => (
                  <SubScoreCell key={m.listingId} member={m} part="transit" />
                ))}
              </Row>
              <Row label={t("cmp.amenitiesScore")}>
                {members.map((m) => (
                  <SubScoreCell key={m.listingId} member={m} part="amenities" />
                ))}
              </Row>
              <Row label={t("cmp.completeness")}>
                {members.map((m) => (
                  <SubScoreCell key={m.listingId} member={m} part="completeness" />
                ))}
              </Row>
            </tbody>
          </table>

          {available[0] ? (
            <p className="mt-4 text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
              {t("cmp.formulaNote")} · {available[0].valueScore.formulaVersion}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-b border-border">
      <th className="py-3 pr-4 text-left text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
        {label}
      </th>
      {children}
    </tr>
  );
}

function Cell({ children }: { children: React.ReactNode }) {
  return <td className="px-4 py-3 tabular-nums text-foreground/80">{children}</td>;
}

function SubScoreCell({
  member,
  part,
}: {
  member: ComparisonMember;
  part: "priceValue" | "transit" | "amenities" | "completeness";
}) {
  if (!member.available) return <Cell>—</Cell>;
  const sub = member.valueScore.subScores[part];
  return (
    <Cell>
      <span title={sub.reason ?? undefined} className={sub.reason ? "text-muted-foreground" : ""}>
        {sub.value.toFixed(2)}
        <span className="ml-1 text-[10px] text-muted-foreground">/{sub.weight}</span>
      </span>
    </Cell>
  );
}
