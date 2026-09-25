"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getAccessToken } from "./auth-storage";
import type { ChatMessage, WsAck, WsReadEvent, WsSyncAck } from "./types";

/**
 * WebSocket base URL. The Socket.IO gateway is mounted on the backend at the
 * `/ws/chat` namespace and is NOT proxied by the Next.js `/api` rewrite, so we
 * connect directly to the backend origin. Configure via NEXT_PUBLIC_WS_URL
 * (defaults to the dev backend on :3000).
 */
const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:3000";
const WS_NAMESPACE = "/ws/chat";

export type ChatSocketStatus =
  | "connecting"
  | "connected"
  | "disconnected"
  | "auth_error"
  | "reauth_required";

export interface UseChatSocketOptions {
  conversationId: string;
  /** Called for every delivered message (own + other participant). */
  onMessage: (message: ChatMessage) => void;
  /** Called when the other participant marks the conversation read. */
  onRead?: (event: WsReadEvent) => void;
  /** Enable the connection (e.g. only when authenticated). */
  enabled?: boolean;
}

export interface ChatSocketApi {
  status: ChatSocketStatus;
  /** Send a message; resolves with the server ack (persisted message or error). */
  send: (body: string) => Promise<WsAck>;
  /** Mark the conversation read. */
  markRead: () => void;
  /** Fetch messages created after a given id (used on reconnect). */
  sync: (afterMessageId: string | null) => Promise<WsSyncAck>;
}

/**
 * Manages a Socket.IO connection to the chat gateway for one conversation:
 * authenticates with the access token, joins the conversation room, relays
 * `message`/`read` events, and surfaces `auth_error`/`reauth_required`. On
 * (re)connect it joins the room; callers can then `sync()` to catch up.
 */
export function useChatSocket({
  conversationId,
  onMessage,
  onRead,
  enabled = true,
}: UseChatSocketOptions): ChatSocketApi {
  const [status, setStatus] = useState<ChatSocketStatus>("connecting");
  const socketRef = useRef<Socket | null>(null);

  // Keep latest callbacks without forcing socket re-creation.
  const onMessageRef = useRef(onMessage);
  const onReadRef = useRef(onRead);
  onMessageRef.current = onMessage;
  onReadRef.current = onRead;

  useEffect(() => {
    if (!enabled || !conversationId) return;
    const token = getAccessToken();
    if (!token) {
      setStatus("auth_error");
      return;
    }

    setStatus("connecting");
    const socket = io(`${WS_URL}${WS_NAMESPACE}`, {
      auth: { token },
      transports: ["websocket"],
      autoConnect: true,
    });
    socketRef.current = socket;

    const joinRoom = () => {
      socket.emit("join", { conversationId }, () => {
        /* ack ignored; join failures surface via error events */
      });
    };

    socket.on("connect", () => {
      setStatus("connected");
      joinRoom();
    });
    socket.on("disconnect", () => setStatus("disconnected"));
    socket.on("connect_error", () => setStatus("disconnected"));

    socket.on("message", (message: ChatMessage) => onMessageRef.current(message));
    socket.on("read", (event: WsReadEvent) => onReadRef.current?.(event));
    socket.on("auth_error", () => setStatus("auth_error"));
    socket.on("reauth_required", () => setStatus("reauth_required"));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [conversationId, enabled]);

  const send = (body: string): Promise<WsAck> =>
    new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: { code: "NOT_CONNECTED", message: "Not connected" } });
        return;
      }
      socket.emit("send", { conversationId, body }, (ack: WsAck) => resolve(ack));
    });

  const markRead = () => {
    socketRef.current?.emit("read", { conversationId }, () => undefined);
  };

  const sync = (afterMessageId: string | null): Promise<WsSyncAck> =>
    new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        resolve({ ok: false, messages: [] });
        return;
      }
      socket.emit(
        "sync",
        { conversationId, afterMessageId: afterMessageId ?? undefined },
        (ack: WsSyncAck) => resolve(ack),
      );
    });

  return { status, send, markRead, sync };
}
