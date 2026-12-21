import { useId } from "react";
import type React from "react";

import styles from "./what-we-offer.module.css";

// ── Private Constants ──

interface Offer {
  readonly audience: string;
  readonly body: string;
}

/** Operator-authored copy, one entry per audience. The wording is fixed. */
const OFFERS: readonly Offer[] = [
  {
    audience: "For fans",
    body: "An open and honest platform for following artists, a transparent way to support the creative work that S/NC is involved in, events, and content.",
  },
  {
    audience: "For creators",
    body: "Studio and artist services including recording, mixing, and mastering, physical release support, independent publishing, and video and audio production.",
  },
  {
    audience: "For industry professionals",
    body: "Freelance work with a pathway to cooperative membership, collaborators, merch, and events.",
  },
];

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
        What we offer
      </h2>
      <ul className={styles.cards}>
        {OFFERS.map((offer) => (
          <li key={offer.audience} className={styles.card}>
            <h3 className={styles.cardHeading}>{offer.audience}</h3>
            <p className={styles.cardBody}>{offer.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
