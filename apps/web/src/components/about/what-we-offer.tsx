import { useId } from "react";
import type React from "react";

import { WHAT_WE_OFFER_COPY } from "./about-copy.js";
import styles from "./what-we-offer.module.css";

// ── Public API ──

/**
 * "What we offer", one card per audience. Shared by the launch landing page and the full
 * platform's About page. It expects to sit beneath the page's `h1`: it renders an `h2` and
 * `h3`s below it, never an `h1` of its own.
 */
export function WhatWeOffer(): React.ReactElement {
  const headingId = useId();

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {WHAT_WE_OFFER_COPY.heading}
      </h2>
      <ul className={styles.cards}>
        {WHAT_WE_OFFER_COPY.offers.map((offer) => (
          <li key={offer.audience} className={styles.card}>
            <h3 className={styles.cardHeading}>{offer.audience}</h3>
            <p className={styles.cardBody}>{offer.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
