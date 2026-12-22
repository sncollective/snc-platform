import { createFileRoute } from "@tanstack/react-router";
import type React from "react";

import { Sparkles } from "lucide-react";
import { clsx } from "clsx/lite";

import type { AdminFounderItem, AdminFoundersResponse, FounderPreferenceRead } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { Button } from "../../components/ui/button.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { EmptyState } from "../../components/ui/empty-state.js";
import { ResponsiveTable } from "../../components/ui/responsive-table.js";
import type { ResponsiveTableColumn } from "../../components/ui/responsive-table.js";
import { useAdminFounders } from "../../hooks/use-admin-founders.js";
import { formatDate, formatPrice } from "../../lib/format.js";
import pageHeadingStyles from "../../styles/page-heading.module.css";
import errorStyles from "../../styles/error-alert.module.css";
import styles from "./founders.module.css";

// ── Private Constants ──

const DESCRIPTION =
  "Founder Supporters of S/NC with their contribution totals and the content and services they would most like to see.";

// ── Columns (shared by the table and card views) ──

type LabelByKey = Readonly<Record<string, string>>;

/** One supporter's preference: the offered label, "Unlisted" for a retired key, "Unset" for none. */
function PreferenceCell({
  preference,
  labelByKey,
}: {
  readonly preference: FounderPreferenceRead | null;
  readonly labelByKey: LabelByKey;
}) {
  if (preference === null) return <span className={styles.muted}>Unset</span>;
  if (!preference.isListed) {
    return <span className={clsx(styles.statusBadge, styles.statusUnlisted)}>Unlisted</span>;
  }
  if (preference.option === "other") {
    return <span>{preference.otherText !== null ? `Other: ${preference.otherText}` : "Other"}</span>;
  }
  return <span>{labelByKey[preference.option] ?? preference.option}</span>;
}

/** Column definitions bound to the labels the preference breakdown reports. */
const buildColumns = (labelByKey: LabelByKey): readonly ResponsiveTableColumn<AdminFounderItem>[] => [
  { key: "name", header: "Name", cardRole: "title", cell: (founder) => founder.name },
  { key: "email", header: "Email", cell: (founder) => founder.email },
  {
    key: "preference",
    header: "Preference",
    cell: (founder) => <PreferenceCell preference={founder.preference} labelByKey={labelByKey} />,
  },
  {
    key: "founderSince",
    header: "Founder since",
    cell: (founder) => formatDate(founder.founderSince),
  },
  {
    key: "contributed",
    header: "Contributed",
    cell: (founder) => `${formatPrice(founder.totalContributedCents)} (${founder.contributionCount})`,
  },
  {
    key: "monthly",
    header: "Monthly",
    cell: (founder) =>
      founder.hasActiveMonthly ? (
        <span className={clsx(styles.statusBadge, styles.statusActive)}>Active</span>
      ) : (
        <span className={styles.muted}>No</span>
      ),
  },
];

// ── Types ──

export interface AdminFoundersLoaderData {
  /** The first page, loaded on the server so the summary never reads "0 Founders" while fetching; `null` when it failed. */
  readonly initialData: AdminFoundersResponse | null;
}

// ── Route ──

export const Route = createFileRoute("/admin/founders")({
  // The aggregates (total, breakdown, write-ins) come with the first page, so loading it here lets
  // the whole summary render with the page instead of flashing an empty one after hydration.
  loader: async (): Promise<AdminFoundersLoaderData> => {
    try {
      const initialData = (await fetchApiServer({ data: "/api/admin/founders?limit=50" })) as AdminFoundersResponse;
      return { initialData };
    } catch {
      return { initialData: null };
    }
  },
  head: () => ({
    meta: [
      { title: "Founders — Admin — S/NC" },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: RouteErrorBoundary,
  component: AdminFoundersPage,
});

// ── Component ──

/**
 * Admin view of Founder Supporters: the total, the preference breakdown (every offered option,
 * `unset` and `unlisted`) with the recent "Other" write-ins, and the newest-first supporter
 * list with contribution totals and a load-more. The `/admin` layout supplies the chrome and
 * the role guard.
 */
function AdminFoundersPage(): React.ReactElement {
  const { initialData } = Route.useLoaderData();
  const list = useAdminFounders(initialData);
  const labelByKey: LabelByKey = Object.fromEntries(
    list.preferenceCounts.map((entry) => [entry.key, entry.label]),
  );

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={pageHeadingStyles.heading}>Founders</h1>
        <p className={styles.subtitle}>
          People who have supported S/NC as Founder Supporters, newest first. Each chose (or can
          still choose) what they would most like the collective to focus on next.
        </p>
      </div>

      {list.error !== null && (
        <p className={errorStyles.error} role="alert">
          {list.error}
        </p>
      )}

      {/* Until the first page arrives there is no total to show: an empty summary here would read
          as "0 Founders" to someone who does have supporters, and after a failed load it would
          stand next to the error saying the same thing. */}
      {!list.isLoading && list.error === null && (
        <section className={styles.summary} aria-labelledby="founder-preferences-heading">
          <h2 id="founder-preferences-heading" className={styles.summaryHeading}>
            <Sparkles size={16} aria-hidden="true" />
            {list.totalFounders} Founder{list.totalFounders === 1 ? "" : "s"}
          </h2>
          <dl className={styles.preferenceBreakdown} aria-label="Preference breakdown">
            {list.preferenceCounts.map((entry) => (
              <div key={entry.key} className={styles.preferenceCount}>
                <dt className={styles.preferenceLabel}>{entry.label}</dt>
                <dd className={styles.preferenceValue}>{entry.count}</dd>
              </div>
            ))}
          </dl>
          {list.otherWriteIns.length > 0 && (
            <div className={styles.writeIns}>
              <h3 className={styles.subHeading}>Recent &ldquo;Other&rdquo; write-ins</h3>
              <ul className={styles.writeInList}>
                {list.otherWriteIns.map((writeIn, index) => (
                  <li key={`${writeIn.userId ?? "anonymous"}-${writeIn.updatedAt}-${index}`} className={styles.writeIn}>
                    <span className={styles.writeInAuthor}>{writeIn.name ?? "Unknown supporter"}</span>
                    <span>&ldquo;{writeIn.otherText}&rdquo;</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {list.isLoading ? (
        <p className={styles.status} role="status">Loading…</p>
      ) : list.error === null && list.items.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={32} aria-hidden="true" />}
          title="No Founder Supporters yet"
          message="Nobody has completed a Founder contribution so far."
        />
      ) : list.items.length > 0 ? (
        <>
          <ResponsiveTable<AdminFounderItem>
            columns={buildColumns(labelByKey)}
            rows={list.items}
            rowKey={(founder) => founder.userId}
            label="Founder Supporters"
            cardAriaLabel={(founder) => founder.name}
          />
          <div className={styles.pagination}>
            <Button
              variant="secondary"
              size="sm"
              loading={list.isLoadingMore}
              disabled={!list.hasNextPage || list.isLoading}
              onClick={list.loadMore}
            >
              Load more
            </Button>
            <span className={styles.pageIndicator}>
              Showing {list.items.length} of {list.totalFounders}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
