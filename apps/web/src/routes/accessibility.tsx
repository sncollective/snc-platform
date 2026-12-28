import { createFileRoute } from "@tanstack/react-router";
import type React from "react";

import { siteUrl } from "../lib/site-url.js";
import styles from "./accessibility.module.css";

// ── Standing copy page ────────────────────────────────────────────────────────
// S/NC's public accessibility statement: the conformance target, how the site is
// checked against it, what is known to fall short, and where to report a barrier.
// It has no loader and no launch-mode guard, so both launch surfaces serve it: a
// statement about the site belongs to the site's own standing pages, beside /privacy.

// ── Private Constants ──

const DESCRIPTION =
  "S/NC's accessibility statement: our WCAG 2.2 Level AA target, how we check for it, known limitations, and how to report a barrier.";

/** Where accessibility feedback is read. */
const FEEDBACK_EMAIL = "info@s-nc.org";

const WCAG_URL = "https://www.w3.org/TR/WCAG22/";

// ── Route ──

export const Route = createFileRoute("/accessibility")({
  head: () => ({
    meta: [
      { title: "Accessibility - S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Accessibility - S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: `${siteUrl()}/accessibility` }],
  }),
  component: AccessibilityPage,
});

// ── Component ──

/** The public accessibility statement for the S/NC website. */
function AccessibilityPage(): React.ReactElement {
  return (
    <article className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>Accessibility</h1>
        <p className={styles.statement}>
          Signal to Noise Collective wants everyone to be able to use this site. This statement
          covers the S/NC website at s-nc.org: the standard we hold it to, how we check it,
          where it falls short today, and how to tell us when it gets in your way.
        </p>
      </header>

      <div className={styles.body}>
        <section className={styles.section}>
          <h2>Our target</h2>
          <p>
            S/NC works to meet the{" "}
            <a href={WCAG_URL}>Web Content Accessibility Guidelines (WCAG) 2.2</a> at Level A
            and Level AA. That is the bar we hold the site to: being able to get around it with
            a keyboard, read it with a screen reader, zoom or resize text, tell links and controls
            apart without relying on color alone, and use it with reduced motion.
          </p>
        </section>

        <section className={styles.section}>
          <h2>How we check</h2>
          <ul className={styles.list}>
            <li>
              <strong>Automated checks:</strong> Our test suite runs axe-core over the
              site&apos;s core public pages against the WCAG 2.0, 2.1 and 2.2 A and AA rules, in
              light and dark appearance and at desktop and phone sizes. A serious or critical
              finding fails the suite.
            </li>
            <li>
              <strong>Keyboard and structure:</strong> Pages are built with real buttons, links
              and labelled inputs, one main heading and one main landmark per page, a skip link
              to the main content, and a visible focus indicator.
            </li>
            <li>
              <strong>Color and motion:</strong> Text and background colors come from a shared
              palette that is checked for contrast, and the site follows your system&apos;s
              reduced-motion setting.
            </li>
          </ul>
          <p>
            Automated tools catch only part of the picture. They cannot judge whether a page
            makes sense or is easy to use, so reports from the people who use the site matter as
            much as any check we run.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Known limitations</h2>
          <ul className={styles.list}>
            <li>
              <strong>Captions and transcripts:</strong> Creators can attach WebVTT captions to
              their videos, and viewers can enable them in the video player. Captions are optional,
              so some uploaded videos may not include them. Creator-uploaded audio does not yet
              have transcripts; that content is not accessible to everyone who needs it.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>Tell us about a barrier</h2>
          <p>
            If any part of this site is hard for you to use, email{" "}
            <a href={`mailto:${FEEDBACK_EMAIL}`}>{FEEDBACK_EMAIL}</a>. Tell us the page address,
            what you were trying to do, and the browser or assistive technology you use, and we
            will look into it and get back to you.
          </p>
        </section>
      </div>
    </article>
  );
}
