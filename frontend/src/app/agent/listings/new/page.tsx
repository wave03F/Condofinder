"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { agentApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { Eyebrow, Notice, Spinner } from "@/components/ui/atoms";
import { ListingForm, formValuesToRequest, type ListingFormValues } from "@/components/listing-form";

export default function NewListingPage() {
  const router = useRouter();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLocale();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const create = useMutation({
    mutationFn: (values: ListingFormValues) => agentApi.create(formValuesToRequest(values)),
    onSuccess: (listing) => router.push(`/agent/listings/${listing.id}/edit`),
    onError: (e) => {
      if (e instanceof ApiError && e.fieldErrors) setFieldErrors(e.fieldErrors);
      else setFormError(t("agent.createError"));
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

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <Link
        href="/agent/listings"
        className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
      >
        {t("agent.backToListings")}
      </Link>
      <header className="mb-8 mt-4">
        <Eyebrow>{t("agent.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("agent.newListing")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("agent.newSubtitle")}</p>
      </header>

      {formError ? <Notice tone="error" className="mb-6 text-red-600">{formError}</Notice> : null}

      <ListingForm
        submitLabel={t("agent.createDraft")}
        submitting={create.isPending}
        fieldErrors={fieldErrors}
        onSubmit={(values) => {
          setFieldErrors({});
          setFormError(null);
          create.mutate(values);
        }}
      />
    </div>
  );
}
