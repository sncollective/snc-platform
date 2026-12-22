"use no memo";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import type { ReactNode } from "react";

import { useSession } from "../lib/auth.js";

// ── Public Types ──

export interface NotificationContextValue {
  /**
   * The live unread count from the chat WebSocket: `null` until a socket reports one, so a
   * consumer can tell "no live count yet" from a real `0`.
   */
  readonly wsCount: number | null;
}

// ── Context ──

const NotificationContext = createContext<NotificationContextValue | null>(null);

// ── Provider ──

export interface NotificationProviderProps {
  readonly children: ReactNode;
  /**
   * The user the server rendered for, used only until the live session resolves. The socket follows
   * the live session from then on, so a client sign-in opens it and a sign-out closes it.
   */
  readonly serverUserId: string | null;
}

/**
 * App-level provider for the live unread notification count.
 *
 * Opens a WebSocket to `/api/chat/ws` to receive `notification_count` events
 * independent of the chat feature, so the notification bell updates on every
 * page (not just `/live`). Does nothing while no user is signed in.
 */
export function NotificationProvider({
  children,
  serverUserId,
}: NotificationProviderProps): React.ReactElement {
  const session = useSession();
  const userId = session.isPending ? serverUserId : session.data?.user.id ?? null;
  const [wsCount, setWsCount] = useState<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reconnectAttemptsRef = useRef(0);

  useEffect(() => {
    // A previous user's count must not linger while the next socket connects.
    setWsCount(null);
    if (userId === null) return;

    let closed = false;

    const connect = (): void => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/chat/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptsRef.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as {
            type: string;
            count?: number;
          };
          if (data.type === "notification_count" && typeof data.count === "number") {
            setWsCount(data.count);
          }
        } catch {
          // Malformed message — ignore
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (closed) return;
        const delay = Math.min(1000 * 2 ** reconnectAttemptsRef.current, 30_000);
        reconnectAttemptsRef.current += 1;
        reconnectTimeoutRef.current = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      closed = true;
      clearTimeout(reconnectTimeoutRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [userId]);

  const value = useMemo<NotificationContextValue>(() => ({ wsCount }), [wsCount]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

// ── Consumer Hook ──

/**
 * The live unread notification count, or `null` when no socket has reported one yet (and outside
 * `NotificationProvider`); the caller decides what to show meanwhile.
 */
export function useNotificationCount(): number | null {
  return useContext(NotificationContext)?.wsCount ?? null;
}
