"use no memo";

import { useEffect, useState } from "react";

import type { AdminFounderItem, AdminFoundersResponse } from "@snc/shared";

import { apiGet } from "../lib/fetch-utils.js";

// ── Private Constants ──

const PAGE_SIZE = 50;

const EMPTY_PAGE: AdminFoundersResponse = {
  totalFounders: 0,
  preferenceCounts: [],
  otherWriteIns: [],
  items: [],
  nextCursor: null,
};

// ── Public API ──

/**
 * The admin Founder Supporters list: the first page with its aggregates (total, preference
 * breakdown, recent "Other" write-ins), then further pages appended by keyset cursor. The
 * aggregates describe the whole supporter base and come with the first page, so loading more
 * only grows the list. `reload` starts again from the first page.
 *
 * `initialData` is the first page the route loaded on the server: it renders at once with nothing
 * to load, so the summary never reads "0 Founders" while the real page is still on its way. Without
 * it the first page is fetched on mount and `isLoading` is true until it arrives.
 */
export function useAdminFounders(initialData?: AdminFoundersResponse | null): {
  readonly items: readonly AdminFounderItem[];
  readonly totalFounders: number;
  readonly preferenceCounts: AdminFoundersResponse["preferenceCounts"];
  readonly otherWriteIns: AdminFoundersResponse["otherWriteIns"];
  readonly hasNextPage: boolean;
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly error: string | null;
  readonly loadMore: () => void;
  readonly reload: () => void;
} {
  const hasInitialData = initialData !== undefined && initialData !== null;
  const [firstPage, setFirstPage] = useState<AdminFoundersResponse>(initialData ?? EMPTY_PAGE);
  const [laterItems, setLaterItems] = useState<readonly AdminFounderItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(initialData?.nextCursor ?? null);
  const [isLoading, setIsLoading] = useState(!hasInitialData);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Reload key 0 is the mount-time fetch, which the server's page stands in for; `reload()` moves past it.
  useEffect(() => {
    if (hasInitialData && reloadKey === 0) return;
    const controller = new AbortController();
    const load = async (): Promise<void> => {
      setIsLoading(true);
      setError(null);
      try {
        const page = await apiGet<AdminFoundersResponse>(
          "/api/admin/founders",
          { limit: PAGE_SIZE },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setFirstPage(page);
        setLaterItems([]);
        setNextCursor(page.nextCursor);
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Failed to load Founder Supporters");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [reloadKey, hasInitialData]);

  const loadMore = (): void => {
    if (nextCursor === null || isLoadingMore) return;
    const cursor = nextCursor;
    setIsLoadingMore(true);
    const load = async (): Promise<void> => {
      try {
        const page = await apiGet<AdminFoundersResponse>("/api/admin/founders", {
          limit: PAGE_SIZE,
          cursor,
        });
        setLaterItems((prev) => [...prev, ...page.items]);
        setNextCursor(page.nextCursor);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load more Founder Supporters");
      } finally {
        setIsLoadingMore(false);
      }
    };
    void load();
  };

  return {
    items: [...firstPage.items, ...laterItems],
    totalFounders: firstPage.totalFounders,
    preferenceCounts: firstPage.preferenceCounts,
    otherWriteIns: firstPage.otherWriteIns,
    hasNextPage: nextCursor !== null,
    isLoading,
    isLoadingMore,
    error,
    loadMore,
    reload: () => { setReloadKey((key) => key + 1); },
  };
}
