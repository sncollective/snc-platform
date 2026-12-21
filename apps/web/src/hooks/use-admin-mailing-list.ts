"use no memo";

import { useEffect, useState } from "react";

import type {
  ListMailingListResponse,
  MailingListCounts,
  MailingListSubscriberItem,
} from "@snc/shared";

import { apiGet } from "../lib/fetch-utils.js";

// ── Public Types ──

/** Statuses the list can be filtered by; `all` disables the filter. */
export type MailingListStatusFilter = "active" | "pending" | "unsubscribed" | "all";

// ── Private Constants ──

const PAGE_SIZE = 50;

const EMPTY_COUNTS: MailingListCounts = { active: 0, pending: 0, unsubscribed: 0, total: 0 };

const fetchPage = async (
  status: MailingListStatusFilter,
  cursor: string | null,
  signal: AbortSignal,
): Promise<ListMailingListResponse> =>
  apiGet<ListMailingListResponse>(
    "/api/admin/mailing-list",
    { status, limit: PAGE_SIZE, cursor: cursor ?? undefined },
    signal,
  );

// ── Public API ──

/**
 * One page of the admin mailing list at a time. The API pages by keyset cursor, so "next"
 * follows the cursor the server handed back and "previous" revisits the cursor the earlier
 * page was fetched with. Counts cover the whole list whatever the filter. Changing the filter
 * starts again from the first page.
 */
export function useAdminMailingList(): {
  readonly statusFilter: MailingListStatusFilter;
  readonly selectStatus: (status: MailingListStatusFilter) => void;
  readonly items: readonly MailingListSubscriberItem[];
  readonly counts: MailingListCounts;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly pageIndex: number;
  readonly hasPreviousPage: boolean;
  readonly hasNextPage: boolean;
  readonly goToPreviousPage: () => void;
  readonly goToNextPage: () => void;
  /** Fetch the current page again, after a change made elsewhere. */
  readonly reload: () => void;
} {
  const [statusFilter, setStatusFilter] = useState<MailingListStatusFilter>("active");
  // The cursor each page is fetched with; the first page needs none.
  const [pageCursors, setPageCursors] = useState<readonly (string | null)[]>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [items, setItems] = useState<readonly MailingListSubscriberItem[]>([]);
  const [counts, setCounts] = useState<MailingListCounts>(EMPTY_COUNTS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const cursor = pageCursors[pageIndex] ?? null;

  useEffect(() => {
    const controller = new AbortController();
    const load = async (): Promise<void> => {
      setIsLoading(true);
      setError(null);
      try {
        const page = await fetchPage(statusFilter, cursor, controller.signal);
        if (controller.signal.aborted) return;
        setItems(page.items);
        setCounts(page.counts);
        setNextCursor(page.nextCursor);
        // A page emptied by a deletion steps back to the one before it.
        if (page.items.length === 0 && pageIndex > 0) setPageIndex(pageIndex - 1);
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Failed to load the mailing list");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    void load();
    return () => {
      controller.abort();
    };
  }, [statusFilter, cursor, pageIndex, reloadKey]);

  const selectStatus = (status: MailingListStatusFilter): void => {
    setStatusFilter(status);
    setPageCursors([null]);
    setPageIndex(0);
  };

  const goToNextPage = (): void => {
    if (nextCursor === null) return;
    setPageCursors((trail) => [...trail.slice(0, pageIndex + 1), nextCursor]);
    setPageIndex(pageIndex + 1);
  };

  const goToPreviousPage = (): void => {
    if (pageIndex > 0) setPageIndex(pageIndex - 1);
  };

  return {
    statusFilter,
    selectStatus,
    items,
    counts,
    isLoading,
    error,
    pageIndex,
    hasPreviousPage: pageIndex > 0,
    hasNextPage: nextCursor !== null,
    goToPreviousPage,
    goToNextPage,
    reload: () => { setReloadKey((key) => key + 1); },
  };
}
