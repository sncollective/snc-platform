import { createFileRoute, redirect } from "@tanstack/react-router";
import type React from "react";

import { EMISSIONS_COPY } from "../components/emissions/emissions-copy.js";
import { isMinimalLaunchMode } from "../lib/config.js";
import { siteUrl } from "../lib/site-url.js";
import styles from "./emissions.module.css";

// ── Standing copy page ────────────────────────────────────────────────────────
// Prose page stating S/NC's environmental commitments and ledger status — no
// feature flag, no API dependency. All visitor-facing copy lives in
// `components/emissions/emissions-copy.ts`. The minimal launch surface sends
// this route home: the page is not part of the launch footprint.

export const Route = createFileRoute("/emissions")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: EMISSIONS_COPY.meta.title },
      { name: "description", content: EMISSIONS_COPY.meta.description },
      { property: "og:title", content: EMISSIONS_COPY.meta.title },
      { property: "og:description", content: EMISSIONS_COPY.meta.description },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: `${siteUrl()}/emissions` }],
  }),
  component: EmissionsStancePage,
});

function EmissionsStancePage(): React.ReactElement {
  return (
    <article className={styles.stancePage}>
      <header className={styles.stanceHeader}>
        <h1 className={styles.stanceHeading}>{EMISSIONS_COPY.heading}</h1>
        <p className={styles.stanceLede}>{EMISSIONS_COPY.lede}</p>
      </header>

      <div className={styles.stanceBody}>
        <section className={styles.stanceSection}>
          <h2>{EMISSIONS_COPY.footprint.heading}</h2>
          <p>{EMISSIONS_COPY.footprint.body}</p>
        </section>

        <section className={styles.stanceSection}>
          <h2>{EMISSIONS_COPY.ledger.heading}</h2>
          <p>{EMISSIONS_COPY.ledger.body}</p>
        </section>

        <section className={styles.stanceSection}>
          <h2>{EMISSIONS_COPY.currentActions.heading}</h2>
          <p>
            {EMISSIONS_COPY.currentActions.beforeLink}
            <a
              href={EMISSIONS_COPY.currentActions.partnerLink.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {EMISSIONS_COPY.currentActions.partnerLink.label}
            </a>
            {EMISSIONS_COPY.currentActions.afterLink}
          </p>
          <p>
            <strong>{EMISSIONS_COPY.currentActions.signOff.author}</strong>,{" "}
            {EMISSIONS_COPY.currentActions.signOff.role}
          </p>
        </section>
      </div>
    </article>
  );
}
