"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dealsApi } from "@/lib/api";
import type { Deal } from "@/lib/types";
import { useLocale } from "@/lib/locale-context";
import { Button, GhostButton } from "@/components/ui/atoms";

interface DealPanelProps {
  conversationId: string;
  /** The viewer's account id (to tell user vs agent participant). */
  viewerId?: string;
  /** Whether the viewer has the AGENT role (gates the "propose" action). */
  isAgentRole?: boolean;
}

/**
 * Deal + review controls shown inside a conversation:
 *   - Agent sees "Close the sale" (propose) when no active deal.
 *   - User sees "Confirm" when a deal is pending.
 *   - After COMPLETED, the user can rate the agent (once).
 */
export function DealPanel({ conversationId, viewerId, isAgentRole }: DealPanelProps) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [err, setErr] = useState<string | null>(null);

  const dealQuery = useQuery({
    queryKey: ["conversation-deal", conversationId],
    queryFn: ({ signal }) => dealsApi.getForConversation(conversationId, signal),
  });

  const deal = dealQuery.data ?? null;
  const isAgent = !!viewerId && !!deal && deal.agentId === viewerId;
  const isUser = !!viewerId && !!deal && deal.userId === viewerId;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["conversation-deal", conversationId] });

  const propose = useMutation({
    mutationFn: () => dealsApi.propose(conversationId),
    onSuccess: invalidate,
    onError: () => setErr(t("deal.proposeError")),
  });
  const confirm = useMutation({
    mutationFn: (dealId: string) => dealsApi.confirm(dealId),
    onSuccess: invalidate,
    onError: () => setErr(t("deal.confirmError")),
  });
  const cancel = useMutation({
    mutationFn: (dealId: string) => dealsApi.cancel(dealId),
    onSuccess: invalidate,
    onError: () => setErr(t("deal.confirmError")),
  });

  if (dealQuery.isLoading) return null;

  const noActiveDeal = !deal || deal.status === "CANCELLED";

  return (
    <div className="border-t border-border pt-3">
      {/* Agent: propose closing when there is no active deal. Backend still
          validates that only the conversation's agent may propose. */}
      {noActiveDeal && isAgentRole ? (
        <div className="flex items-center gap-3">
          <Button onClick={() => { setErr(null); propose.mutate(); }} disabled={propose.isPending}>
            {propose.isPending ? t("deal.proposing") : t("deal.closeSale")}
          </Button>
        </div>
      ) : null}

      {deal && deal.status === "PENDING_CONFIRMATION" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {isAgent ? t("deal.pendingAgent") : t("deal.pendingUser")}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {isUser ? (
              <Button
                onClick={() => { setErr(null); confirm.mutate(deal.id); }}
                disabled={confirm.isPending}
              >
                {confirm.isPending ? t("deal.confirming") : t("deal.confirm")}
              </Button>
            ) : null}
            <GhostButton
              onClick={() => { setErr(null); cancel.mutate(deal.id); }}
              disabled={cancel.isPending}
            >
              {t("deal.cancel")}
            </GhostButton>
          </div>
        </div>
      ) : null}

      {deal && deal.status === "COMPLETED" ? (
        <CompletedDeal deal={deal} canReview={isUser} />
      ) : null}

      {err ? (
        <p role="alert" aria-live="assertive" className="mt-2 text-xs text-red-600">
          {err}
        </p>
      ) : null}
    </div>
  );
}

/** True only when the viewer is the conversation's agent (deal not yet created uses null). */
function CompletedDeal({ deal, canReview }: { deal: Deal; canReview: boolean }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () => dealsApi.review(deal.id, { rating, comment: comment.trim() || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversation-deal", deal.conversationId] });
      queryClient.invalidateQueries({ queryKey: ["agent-rating", deal.agentId] });
    },
    onError: () => setErr(t("deal.reviewError")),
  });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-foreground">✓ {t("deal.completed")}</p>

      {deal.reviewed ? (
        <p className="text-sm text-muted-foreground">{t("deal.reviewed")}</p>
      ) : canReview ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (rating >= 1) {
              setErr(null);
              submit.mutate();
            }
          }}
          className="flex flex-col gap-3"
        >
          <div>
            <span className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
              {t("deal.rateAgent")}
            </span>
            <div className="flex gap-1" role="radiogroup" aria-label={t("deal.yourRating")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n}`}
                  onClick={() => setRating(n)}
                  className={`text-2xl leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    n <= rating ? "text-foreground" : "text-muted-foreground/40 hover:text-muted-foreground"
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
          <div>
            <label
              htmlFor="deal-comment"
              className="mb-1 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground"
            >
              {t("deal.commentOptional")}
            </label>
            <textarea
              id="deal-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder={t("deal.commentPlaceholder")}
              className="w-full resize-y border-b border-border bg-transparent py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>
          <Button type="submit" disabled={rating < 1 || submit.isPending} className="self-start">
            {submit.isPending ? t("deal.submitting") : t("deal.submitReview")}
          </Button>
          {err ? (
            <p role="alert" aria-live="assertive" className="text-xs text-red-600">
              {err}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
