import { Link } from "@tanstack/react-router";
import type React from "react";

import { WhatWeOffer } from "../about/what-we-offer.js";
import { MailingListSignupForm } from "./mailing-list-signup-form.js";
import { LAUNCH_LANDING_COPY as COPY } from "./launch-landing-copy.js";
import buttonStyles from "../../styles/button.module.css";
import styles from "./launch-landing.module.css";

// ── Public API ──

/**
 * The minimal launch surface's home page: who S/NC is, what it offers, a way to start a
 * Studio inquiry, and the mailing-list signup. It renders the page's `h1`; the root layout
 * supplies the surrounding chrome.
 */
export function LaunchLanding(): React.ReactElement {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>{COPY.page.heading}</h1>
        <p className={styles.summary}>{COPY.page.summary}</p>
      </header>

      <WhatWeOffer />

      <section className={styles.section} aria-labelledby="launch-studio-cta-heading">
        <h2 id="launch-studio-cta-heading" className={styles.sectionHeading}>
          {COPY.studioCta.heading}
        </h2>
        <Link to="/studio/inquire" className={buttonStyles.primaryButtonLink}>
          {COPY.studioCta.button}
        </Link>
      </section>

      <section className={styles.section} aria-labelledby="launch-mailing-list-heading">
        <h2 id="launch-mailing-list-heading" className={styles.sectionHeading}>
          {COPY.mailingList.heading}
        </h2>
        <p className={styles.sectionIntro}>{COPY.mailingList.intro}</p>
        <MailingListSignupForm />
      </section>
    </div>
  );
}
