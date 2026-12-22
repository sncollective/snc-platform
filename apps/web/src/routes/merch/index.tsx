import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import type React from "react";
import { Package } from "lucide-react";
import * as z from "zod/mini";
import type { MerchProduct } from "@snc/shared";

import { ComingSoon } from "../../components/coming-soon/coming-soon.js";
import { ProductCard } from "../../components/merch/product-card.js";
import { useCursorPagination } from "../../hooks/use-cursor-pagination.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../../lib/config.js";
import successStyles from "../../styles/success-alert.module.css";
import styles from "./merch-index.module.css";
import listingStyles from "../../styles/listing-page.module.css";

// ── Route ──

const MerchSearchSchema = z.object({
  creatorId: z.optional(z.string()),
  status: z.optional(z.string()),
});

export const Route = createFileRoute("/merch/")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  validateSearch: MerchSearchSchema,
  head: () => ({
    meta: [
      { title: "Merch — S/NC" },
      { name: "description", content: "Browse merch from S/NC creators." },
      { property: "og:title", content: "Merch — S/NC" },
      { property: "og:description", content: "Browse merch from S/NC creators." },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://s-nc.org/merch" }],
  }),
  component: MerchPage,
});

// ── Component ──

function MerchPage(): React.ReactElement {
  if (!isFeatureEnabled("merch")) return <ComingSoon feature="merch" />;

  const search = Route.useSearch();

  const creatorId = search.creatorId ?? null;
  const status = search.status ?? null;

  const { items, nextCursor, isLoading, error, loadMore } =
    useCursorPagination<MerchProduct>({
      buildUrl: (cursor) =>
        buildMerchUrl({ creatorId, cursor, limit: 12 }),
      deps: [creatorId],
    });

  return (
    <div className={styles.merchPage}>
      <h1 className={styles.pageHeading}>Merch</h1>

      {status === "success" && (
        <div className={successStyles.success} role="status">
          Purchase complete! Thank you for your order.
        </div>
      )}

      {status === "cancel" && (
        <div className={styles.bannerInfo} role="status">
          Checkout was canceled. No charges were made.
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <p className={listingStyles.status}>Loading...</p>
      ) : items.length === 0 ? (
        // An empty shelf and an unreachable store read the same to a visitor: nothing to buy yet.
        <MerchEmptyState />
      ) : (
        <>
          <div className="content-grid">
            {items.map((product) => (
              <ProductCard key={product.handle} product={product} />
            ))}
          </div>
          {nextCursor && (
            <div className={listingStyles.loadMoreWrapper}>
              <button
                type="button"
                className={listingStyles.loadMoreButton}
                onClick={loadMore}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Components ──

/** The empty shelf: a framed card with somewhere to go, not a bare line in the page. */
function MerchEmptyState(): React.ReactElement {
  return (
    <div className={styles.emptyCard}>
      <Package className={styles.emptyIcon} size={32} aria-hidden="true" />
      <p className={styles.emptyTitle}>Merch coming soon.</p>
      <p className={styles.emptyText}>
        When S/NC creators have something to sell, it will show up here.
      </p>
      <div className={styles.emptyLinks}>
        <Link to="/creators" className={styles.emptyLink}>
          Browse creators
        </Link>
        <Link to="/feed" className={styles.emptyLink}>
          Explore the feed
        </Link>
      </div>
    </div>
  );
}

// ── Private Helpers ──

function buildMerchUrl({
  creatorId,
  cursor,
  limit,
}: {
  creatorId: string | null;
  cursor: string | null;
  limit: number;
}): string {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (creatorId) {
    params.set("creatorId", creatorId);
  }
  if (cursor) {
    params.set("cursor", cursor);
  }
  return `/api/merch?${params.toString()}`;
}
