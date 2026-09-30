"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { chatApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useChatSocket } from "@/lib/chat-socket";
import { useLocale } from "@/lib/locale-context";
import { DealPanel } from "@/components/deal-panel";
import { MESSAGE_MAX_LENGTH, type ChatMessage } from "@/lib/types";
import { Eyebrow, Notice, Spinner } from "@/components/ui/atoms";

export default function ChatRoomPage() {
  const params = useParams<{ id: string }>();
  const conversationId = params?.id as string;
  const router = useRouter();
  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const { t } = useLocale();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [sending, setSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const lastMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    lastMessageIdRef.current = messages.length ? messages[messages.length - 1].id : null;
  }, [messages]);

  const mergeMessages = useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const merged = [...prev];
      for (const m of incoming) {
        if (!seen.has(m.id)) {
          merged.push(m);
          seen.add(m.id);
        }
      }
      merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return merged;
    });
  }, []);

  const handleMessage = useCallback(
    (message: ChatMessage) => mergeMessages([message]),
    [mergeMessages],
  );

  const { status, send, markRead, sync } = useChatSocket({
    conversationId,
    onMessage: handleMessage,
    enabled: isAuthenticated && !!conversationId,
  });

  // Load history via REST once.
  useEffect(() => {
    if (!isAuthenticated || !conversationId) return;
    let cancelled = false;
    setLoadingHistory(true);
    setHistoryError(false);
    chatApi
      .history(conversationId)
      .then((page) => {
        if (cancelled) return;
        const ordered = [...page.items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setMessages(ordered);
      })
      .catch(() => !cancelled && setHistoryError(true))
      .finally(() => !cancelled && setLoadingHistory(false));
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, conversationId]);

  // On (re)connect: sync missed messages, then mark read.
  useEffect(() => {
    if (status !== "connected") return;
    let cancelled = false;
    void sync(lastMessageIdRef.current).then((ack) => {
      if (cancelled || !ack.ok) return;
      if (ack.messages.length) mergeMessages(ack.messages);
      markRead();
    });
    return () => {
      cancelled = true;
    };
  }, [status, sync, markRead, mergeMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    if (status === "connected") {
      const ack = await send(body);
      if (ack.ok && ack.message) {
        mergeMessages([ack.message]);
        setDraft("");
      }
    } else {
      try {
        const message = await chatApi.send(conversationId, body);
        mergeMessages([message]);
        setDraft("");
      } catch {
        /* surfaced via connection status */
      }
    }
    setSending(false);
  };

  const statusLabel = useMemo(() => {
    switch (status) {
      case "connected":
        return { text: t("chat.live"), tone: "text-green-700" };
      case "connecting":
        return { text: t("chat.connecting"), tone: "text-muted-foreground" };
      case "reauth_required":
        return { text: t("chat.reauth"), tone: "text-amber-700" };
      case "auth_error":
        return { text: t("chat.notAuthenticated"), tone: "text-red-600" };
      default:
        return { text: t("chat.offline"), tone: "text-muted-foreground" };
    }
  }, [status, t]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!isAuthenticated) return null;

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-3xl flex-col px-6 py-6">
      <header className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <Link
            href="/search"
            className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
          >
            {t("chat.backToListings")}
          </Link>
          <h1 className="mt-1 text-lg font-semibold tracking-tight">{t("chat.conversation")}</h1>
        </div>
        <span className={`text-[11px] uppercase tracking-[0.15em] ${statusLabel.tone}`}>
          {statusLabel.text}
        </span>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto py-6">
        {loadingHistory ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : historyError ? (
          <Notice tone="error">{t("chat.historyError")}</Notice>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center">
            <Eyebrow>{t("chat.noMessages")}</Eyebrow>
            <p className="mt-2 text-sm text-muted-foreground">{t("chat.sayHello")}</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = user?.id && m.senderId === user.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                    mine ? "bg-foreground text-background" : "border border-border bg-background text-foreground"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-1 text-[10px] ${mine ? "text-background/50" : "text-muted-foreground"}`}>
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Deal + review controls */}
      <DealPanel
        conversationId={conversationId}
        viewerId={user?.id}
        isAgentRole={user?.role === "AGENT"}
      />

      <form onSubmit={submit} className="flex items-end gap-3 border-t border-border pt-4">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit(e);
            }
          }}
          placeholder={t("chat.typeMessage")}
          rows={1}
          maxLength={MESSAGE_MAX_LENGTH}
          className="max-h-32 min-h-[2.5rem] flex-1 resize-none border-b border-border bg-transparent py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="shrink-0 rounded-full bg-foreground px-6 py-2.5 text-xs uppercase tracking-[0.15em] text-background transition-opacity hover:opacity-80 disabled:opacity-40"
        >
          {sending ? t("chat.sending") : t("chat.send")}
        </button>
      </form>
    </div>
  );
}
