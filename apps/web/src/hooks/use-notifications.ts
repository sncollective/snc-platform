import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";

import type { InboxNotification, InboxNotificationsResponse, UnreadCountResponse } from "@snc/shared";

import { apiGet, apiMutate } from "../lib/fetch-utils.js";

// ── Public Types ──

export interface UseNotificationsResult {
  readonly notifications: readonly InboxNotification[];
  readonly isLoading: boolean;
  readonly initialCount: number;
  readonly fetchNotifications: () => Promise<void>;
  /** Marks the notification read, then follows an in-app `actionUrl` through the router. */
  readonly markRead: (notification: InboxNotification) => Promise<void>;
  readonly markAllRead: () => Promise<void>;
}

// ── Private Helpers ──

/** Whether a notification's `actionUrl` stays inside the app: a path, never a protocol-relative URL. */
const isInAppPath = (actionUrl: string): boolean =>
  actionUrl.startsWith("/") && !actionUrl.startsWith("//");

// ── Public API ──

/**
 * Notification inbox data + actions.
 *
 * Seeds initialCount from REST on mount; caller combines with WS count for display.
 * Exposes fetch/mark-read/mark-all-read actions — caller owns open/close UI.
 */
export function useNotifications(): UseNotificationsResult {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [initialCount, setInitialCount] = useState(0);

  // On initial render, seed unread count from REST (WS may not be connected yet)
  useEffect(() => {
    apiGet<UnreadCountResponse>("/api/notifications/unread-count")
      .then((data) => {
        if (data.count > 0) {
          setInitialCount(data.count);
        }
      })
      .catch(() => {
        // Non-critical — badge will update when WS connects
      });
  }, []);

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await apiGet<InboxNotificationsResponse>("/api/notifications", { limit: 10 });
      setNotifications(data.notifications);
    } catch {
      // Non-critical
    } finally {
      setIsLoading(false);
    }
  }, []);

  const markRead = useCallback(async (notification: InboxNotification) => {
    if (!notification.read) {
      try {
        await apiMutate(`/api/notifications/${notification.id}/read`, { method: "PATCH" });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)),
        );
      } catch {
        // Non-critical
      }
    }
    // An in-app path is followed with a router navigation, which keeps the shell (and anything
    // playing in it) mounted; only the app's own relative paths are honoured. A protocol-relative
    // URL (`//host/path`) starts with a slash but leaves the site, so it is not an in-app path.
    if (notification.actionUrl && isInAppPath(notification.actionUrl)) {
      void navigate({ href: notification.actionUrl });
    }
  }, [navigate]);

  const markAllRead = useCallback(async () => {
    try {
      await apiMutate("/api/notifications/read-all", { method: "POST" });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setInitialCount(0);
    } catch {
      // Non-critical
    }
  }, []);

  return {
    notifications,
    isLoading,
    initialCount,
    fetchNotifications,
    markRead,
    markAllRead,
  };
}
