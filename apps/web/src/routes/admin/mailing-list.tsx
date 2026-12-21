import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";
import { Download, Users } from "lucide-react";
import { clsx } from "clsx/lite";

import type {
  AdminDeleteMailingListResponse,
  AdminUnsubscribeMailingListResponse,
  MailingListCounts,
  MailingListStatus,
  MailingListSubscriberItem,
} from "@snc/shared";
import { MAILING_LIST_STATUSES } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { Button } from "../../components/ui/button.js";
import { ConfirmDialog } from "../../components/ui/confirm-dialog.js";
import { EmptyState } from "../../components/ui/empty-state.js";
import { ResponsiveTable } from "../../components/ui/responsive-table.js";
import type { ResponsiveTableColumn } from "../../components/ui/responsive-table.js";
import { toaster } from "../../components/ui/toast.js";
import { useAdminMailingList } from "../../hooks/use-admin-mailing-list.js";
import type { MailingListStatusFilter } from "../../hooks/use-admin-mailing-list.js";
import { formatDate } from "../../lib/format.js";
import { apiMutate, throwIfNotOk } from "../../lib/fetch-utils.js";
import errorStyles from "../../styles/error-alert.module.css";
import pageHeadingStyles from "../../styles/page-heading.module.css";
import styles from "./mailing-list.module.css";

// ── Private Types ──

interface PendingAction {
  readonly kind: "unsubscribe" | "delete";
  readonly subscriber: MailingListSubscriberItem;
}

// ── Private Constants ──

const DESCRIPTION =
  "Manage the S/NC mailing list: subscribers by status, an export of active subscribers, and unsubscribe or delete actions.";

/** Mirrors the filename the export endpoint sends. */
const EXPORT_FILE_NAME = "snc-mailing-list.csv";

const STATUS_LABELS: Record<MailingListStatus, string> = {
  active: "Active",
  pending: "Pending",
  unsubscribed: "Unsubscribed",
};

const STATUS_BADGE_CLASS: Record<MailingListStatus, string | undefined> = {
  active: styles.statusActive,
  pending: styles.statusPending,
  unsubscribed: styles.statusUnsubscribed,
};

const STATUS_FILTERS: readonly MailingListStatusFilter[] = [...MAILING_LIST_STATUSES, "all"];

const COLUMNS: readonly ResponsiveTableColumn<MailingListSubscriberItem>[] = [
  { key: "email", header: "Email", cardRole: "title", cell: (subscriber) => subscriber.email },
  { key: "name", header: "Name", cell: (subscriber) => subscriber.name },
  {
    key: "status",
    header: "Status",
    cell: (subscriber) => (
      <span className={clsx(styles.statusBadge, STATUS_BADGE_CLASS[subscriber.status])}>
        {STATUS_LABELS[subscriber.status]}
      </span>
    ),
  },
  {
    key: "confirmedAt",
    header: "Confirmed",
    cell: (subscriber) =>
      subscriber.confirmedAt === null ? "Not yet" : formatDate(subscriber.confirmedAt),
  },
  {
    key: "createdAt",
    header: "Signed up",
    cell: (subscriber) => formatDate(subscriber.createdAt),
  },
];

const filterLabel = (filter: MailingListStatusFilter): string =>
  filter === "all" ? "All" : STATUS_LABELS[filter];

/** Counts cover the whole list, so each filter can show how many it would list. */
const filterCount = (filter: MailingListStatusFilter, counts: MailingListCounts): number => {
  if (filter === "all") return counts.total;
  return counts[filter];
};

// ── Private Helpers ──

/** Save a fetched response as a file, as a download link would, without leaving the page. */
const saveResponseAsFile = async (response: Response, fileName: string): Promise<void> => {
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const errorMessage = (error: unknown, fallback: string): string => {
  // A proxy's error page or an empty reason leaves no message; the visitor still needs one.
  const message = error instanceof Error ? error.message.trim() : "";
  return message.length > 0 ? message : fallback;
};

// ── Private Hooks ──

/** Row actions and the export, with the confirmation they need and the feedback they produce. */
function useSubscriberActions(onChanged: () => void): {
  readonly pendingUnsubscribe: MailingListSubscriberItem | null;
  readonly pendingDelete: MailingListSubscriberItem | null;
  readonly requestUnsubscribe: (subscriber: MailingListSubscriberItem) => void;
  readonly requestDelete: (subscriber: MailingListSubscriberItem) => void;
  readonly cancelPending: () => void;
  readonly confirmPending: () => Promise<void>;
  readonly isActing: boolean;
  readonly isExporting: boolean;
  readonly exportCsv: () => Promise<void>;
  readonly error: string | null;
  readonly clearError: () => void;
} {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [isActing, setIsActing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subscriberFor = (kind: PendingAction["kind"]): MailingListSubscriberItem | null =>
    pending !== null && pending.kind === kind ? pending.subscriber : null;

  const confirmPending = async (): Promise<void> => {
    if (pending === null) return;
    const { kind, subscriber } = pending;
    setIsActing(true);
    try {
      const endpoint = `/api/admin/mailing-list/${encodeURIComponent(subscriber.id)}`;
      if (kind === "unsubscribe") {
        await apiMutate<AdminUnsubscribeMailingListResponse>(`${endpoint}/unsubscribe`, {
          method: "POST",
        });
      } else {
        await apiMutate<AdminDeleteMailingListResponse>(endpoint, { method: "DELETE" });
      }
      toaster.success({
        title: kind === "unsubscribe" ? "Subscriber unsubscribed" : "Subscriber deleted",
      });
      onChanged();
    } catch (e) {
      setError(errorMessage(e, "The action did not go through. Please try again."));
    } finally {
      setIsActing(false);
      setPending(null);
    }
  };

  const exportCsv = async (): Promise<void> => {
    setIsExporting(true);
    try {
      const response = await fetch("/api/admin/mailing-list/export", { credentials: "include" });
      await throwIfNotOk(response);
      await saveResponseAsFile(response, EXPORT_FILE_NAME);
    } catch (e) {
      setError(errorMessage(e, "The export did not go through. Please try again."));
    } finally {
      setIsExporting(false);
    }
  };

  return {
    pendingUnsubscribe: subscriberFor("unsubscribe"),
    pendingDelete: subscriberFor("delete"),
    requestUnsubscribe: (subscriber) => { setError(null); setPending({ kind: "unsubscribe", subscriber }); },
    requestDelete: (subscriber) => { setError(null); setPending({ kind: "delete", subscriber }); },
    cancelPending: () => { setPending(null); },
    confirmPending,
    isActing,
    isExporting,
    exportCsv,
    error,
    clearError: () => { setError(null); },
  };
}

// ── Route ──

export const Route = createFileRoute("/admin/mailing-list")({
  head: () => ({
    meta: [
      { title: "Mailing List — Admin — S/NC" },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: RouteErrorBoundary,
  component: AdminMailingListPage,
});

// ── Component ──

/**
 * Admin view of the mailing list: counts and a filter by status, one page of subscribers at a
 * time, an export of the active subscribers, and per-row unsubscribe and delete actions behind
 * a confirmation. The `/admin` layout supplies the page chrome and the role guard.
 */
function AdminMailingListPage(): React.ReactElement {
  const list = useAdminMailingList();
  const actions = useSubscriberActions(list.reload);

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={pageHeadingStyles.heading}>Mailing List</h1>
        <p className={styles.subtitle}>
          People who signed up for S/NC updates. Subscription is double opt-in: an address is
          active only after it confirmed the email we sent.
        </p>
      </div>

      <div className={styles.export}>
        <Button
          variant="secondary"
          size="sm"
          loading={actions.isExporting}
          onClick={() => { void actions.exportCsv(); }}
        >
          <Download size={16} aria-hidden="true" />
          Export active CSV
        </Button>
        <p className={styles.exportNote}>
          The export lists every active subscriber&rsquo;s name and email address, each with a
          working unsubscribe link. Treat it like a password file: keep it somewhere encrypted
          and delete it when you are done.
        </p>
      </div>

      {actions.error !== null && (
        <p className={errorStyles.error} role="alert">
          {actions.error}
        </p>
      )}
      {list.error !== null && (
        <p className={errorStyles.error} role="alert">
          {list.error}
        </p>
      )}

      <div className={styles.filters} role="group" aria-label="Filter subscribers by status">
        {STATUS_FILTERS.map((filter) => {
          const isSelected = filter === list.statusFilter;
          return (
            <button
              key={filter}
              type="button"
              className={clsx(styles.filterButton, isSelected && styles.filterButtonActive)}
              aria-pressed={isSelected}
              onClick={() => { actions.clearError(); list.selectStatus(filter); }}
            >
              {filterLabel(filter)}
              <span className={styles.filterCount}>{filterCount(filter, list.counts)}</span>
            </button>
          );
        })}
      </div>

      {list.isLoading ? (
        <p className={styles.status} role="status">Loading…</p>
      ) : list.error === null && list.items.length === 0 ? (
        <EmptyState
          icon={<Users size={32} aria-hidden="true" />}
          title="No subscribers"
          message={
            list.statusFilter === "all"
              ? "Nobody has signed up yet."
              : `No ${filterLabel(list.statusFilter).toLowerCase()} subscribers.`
          }
        />
      ) : list.error === null ? (
        <>
          <ResponsiveTable<MailingListSubscriberItem>
            columns={COLUMNS}
            rows={list.items}
            rowKey={(subscriber) => subscriber.id}
            label="Mailing list subscribers"
            cardAriaLabel={(subscriber) => subscriber.email}
            actions={(subscriber) => (
              <>
                {subscriber.status !== "unsubscribed" && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Unsubscribe ${subscriber.email}`}
                    onClick={() => { actions.requestUnsubscribe(subscriber); }}
                  >
                    Unsubscribe
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  aria-label={`Delete ${subscriber.email}`}
                  onClick={() => { actions.requestDelete(subscriber); }}
                >
                  Delete
                </Button>
              </>
            )}
          />
          <div className={styles.pagination}>
            <Button
              variant="secondary"
              size="sm"
              disabled={!list.hasPreviousPage || list.isLoading}
              onClick={list.goToPreviousPage}
            >
              Previous
            </Button>
            <span className={styles.pageIndicator}>Page {list.pageIndex + 1}</span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!list.hasNextPage || list.isLoading}
              onClick={list.goToNextPage}
            >
              Next
            </Button>
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={actions.pendingUnsubscribe !== null}
        title="Unsubscribe this subscriber?"
        confirmLabel="Unsubscribe"
        isPending={actions.isActing}
        onConfirm={() => { void actions.confirmPending(); }}
        onCancel={actions.cancelPending}
      >
        {actions.pendingUnsubscribe !== null && (
          <>
            Unsubscribing {actions.pendingUnsubscribe.name} ({actions.pendingUnsubscribe.email})
            {" "}stops mailing-list emails to that address. They can sign up again later.
          </>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={actions.pendingDelete !== null}
        title="Delete this subscriber?"
        confirmLabel="Delete subscriber"
        isPending={actions.isActing}
        onConfirm={() => { void actions.confirmPending(); }}
        onCancel={actions.cancelPending}
      >
        {actions.pendingDelete !== null && (
          <>
            Deleting {actions.pendingDelete.name} ({actions.pendingDelete.email}) removes them
            and their consent history from the list. This cannot be undone.
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
