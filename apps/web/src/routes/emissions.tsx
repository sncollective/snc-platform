import { createFileRoute, redirect } from "@tanstack/react-router";
import type React from "react";

import { isMinimalLaunchMode } from "../lib/config.js";

import { siteUrl } from "../lib/site-url.js";
import styles from "./emissions.module.css";

// ── Standing copy page ────────────────────────────────────────────────────────
// Prose page stating S/NC's environmental commitments and ledger status — no
// feature flag, no API dependency. Copy authored by Kevin Cook (2026-12-20).
// The minimal launch surface sends this route home: the page is not part of
// the launch footprint.

export const Route = createFileRoute("/emissions")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Emissions - S/NC" },
      {
        name: "description",
        content: "Our carbon footprint commitments and ledger.",
      },
      { property: "og:title", content: "Emissions - S/NC" },
      {
        property: "og:description",
        content: "Our carbon footprint commitments and ledger.",
      },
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
        <h1 className={styles.stanceHeading}>Emissions</h1>
        <p className={styles.stanceLede}>
          At S/NC we believe in environmental stewardship as part of our
          commitment to sustainable business practices, and working with goods,
          services, and artists who hold similar values. To that end, S/NC will
          be transparently disclosing our efforts to stay true to these causes
          so our community is fully informed on the provenance and impact of
          everything you find on this platform. Please help keep us honest so we
          can grow together.
        </p>
      </header>

      <div className={styles.stanceBody}>
        <section className={styles.stanceSection}>
          <h2>What creates our footprint</h2>
          <p>
            Our footprint is driven by digital infrastructure (servers, storage,
            transcoding, streaming), studio operations, transportation, and physical
            runs like vinyl pressings, merch, shipping, etc. We&apos;re working to
            minimize our impact in all of these areas, and offset or sequester carbon
            as best we can without greenwashing.
          </p>
        </section>

        <section className={styles.stanceSection}>
          <h2>Where our ledger stands</h2>
          <p>
            It&apos;s frankly difficult to build an honest ledger in all of these
            areas, and we want to post solid numbers and methodology rather than
            guesswork, so this page is currently a placeholder.
          </p>
        </section>

        <section className={styles.stanceSection}>
          <h2>What we&apos;re doing now</h2>
          <p>
            For now, I can say that our first vinyl press run is with{" "}
            <a
              href="https://www.audiodromevinyl.com/our-philosophy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Audiodrome Vinyl
            </a>
            , who is currently in the process of sourcing Evo Vinyl (a bio-PVC
            alternative) and uses recycled water, solar energy, and reusable
            gloves, among other sustainable practices. Any merch that we offer
            will be with partners who offer ethically sourced and
            environmentally friendly materials. I look forward to providing more
            details in the future.
          </p>
          <p>
            <strong>Kevin Cook</strong>, Executive Producer
          </p>
        </section>
      </div>
    </article>
  );
}
