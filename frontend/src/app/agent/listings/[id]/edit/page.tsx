"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agentApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import type { ListingFull } from "@/lib/types";
import { Badge, Button, Eyebrow, GhostButton, Notice, Spinner } from "@/components/ui/atoms";
import { ListingForm, formValuesToRequest, type ListingFormValues } from "@/components/listing-form";
import { ImageManager } from "@/components/image-manager";

const STATUS_TONE: Record<string, string> = {
  DRAFT: "border-border text-muted-foreground",
  PENDING_REVIEW: "border-amber-400 text-amber-700",
  APPROVED: "border-green-500 text-green-700",
  REJECTED: "border-red-400 text-red-600",
  ARCHIVED: "border-border text-muted-foreground",
};

export default function EditListingPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id as string;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLocale();

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const { data, isLoading, error } = useQuery<ListingFull>({
    queryKey: ["my-listing", id],
    enabled: isAuthenticated && !!id,
    queryFn: ({ signal }) => agentApi.getMine(id, signal),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["my-listing", id] });
    queryClient.invalidateQueries({ queryKey: ["my-listings"] });
  };

  const update = useMutation({
    mutationFn: (values: ListingFormValues) => agentApi.update(id, formValuesToRequest(values)),
    onSuccess: () => {
      setMsg(t("agent.changesSaved"));
      setFieldErrors({});
      invalidate();
    },
    onError: (e) => {
      setMsg(null);
      if (e instanceof ApiError && e.fieldErrors) setFieldErrors(e.fieldErrors);
      else setActionErr(t("agent.saveError"));
    },
  });

  const submit = useMutation({
    mutationFn: () => agentApi.submit(id),
    onSuccess: () => {
      setActionErr(null);
      setMsg(t("agent.submitted"));
      invalidate();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422)
        setActionErr(t("agent.submitIncomplete"));
      else setActionErr(t("agent.submitError"));
    },
  });

  const archive = useMutation({
    mutationFn: () => agentApi.archive(id),
    onSuccess: () => {
      setActionErr(null);
      setMsg(t("agent.archived"));
      invalidate();
    },
    onError: () => setActionErr(t("agent.archiveError")),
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
        <Notice>{t("agent.unavailable")}</Notice>
        <div className="mt-6 text-center">
          <Link href="/agent/listings">
            <GhostButton>{t("agent.backToMyListings")}</GhostButton>
          </Link>
        </div>
      </div>
    );
  }

  const l = data;
  const canSubmit = l.status === "DRAFT" || l.status === "REJECTED";
  const canArchive = l.status !== "ARCHIVED";

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <Link
        href="/agent/listings"
        className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
      >
        {t("agent.backToListings")}
      </Link>

      <header className="mb-8 mt-4 flex items-start justify-between gap-4">
        <div>
          <Eyebrow>{t("agent.editEyebrow")}</Eyebrow>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{l.title}</h1>
        </div>
        <Badge className={STATUS_TONE[l.status] ?? "border-border text-muted-foreground"}>
          {String(l.status).replace("_", " ")}
        </Badge>
      </header>

      {l.status === "REJECTED" && l.rejectionReason ? (
        <Notice className="mb-6 border-red-200 text-left text-red-700">
          <strong className="mb-1 block uppercase tracking-wide">{t("agent.rejected")}</strong>
          {l.rejectionReason}
        </Notice>
      ) : null}

      {msg ? <p role="status" aria-live="polite" className="mb-4 text-xs text-green-700">{msg}</p> : null}
      {actionErr ? <Notice tone="error" className="mb-6 text-red-600">{actionErr}</Notice> : null}

      <ListingForm
        initial={l}
        submitLabel={t("agent.saveChanges")}
        submitting={update.isPending}
        fieldErrors={fieldErrors}
        onSubmit={(values) => {
          setActionErr(null);
          update.mutate(values);
        }}
      />

      <div className="mt-10">
        <ImageManager listingId={l.id} images={l.images} onChanged={invalidate} />
      </div>

      <section className="mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-8">
        {canSubmit ? (
          <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
            {submit.isPending ? t("agent.submitting") : t("agent.submitForReview")}
          </Button>
        ) : null}
        {canArchive ? (
          <GhostButton onClick={() => archive.mutate()} disabled={archive.isPending}>
            {archive.isPending ? t("agent.archiving") : t("agent.archive")}
          </GhostButton>
        ) : null}
        <span className="text-xs text-muted-foreground">{t("agent.editApprovedNote")}</span>
      </section>
    </div>
  );
}
