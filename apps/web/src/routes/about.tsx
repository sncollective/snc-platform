import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import type React from "react";

import { isMinimalLaunchMode } from "../lib/config.js";
import { WhatWeOffer } from "../components/about/what-we-offer.js";

import styles from "./about.module.css";

// ── Standing copy page ────────────────────────────────────────────────────────
// Full-platform prose page covering S/NC's philosophy, cooperative structure,
// personnel, and links to deeper policies. Copy authored by Kevin Cook
// (2026-12-21). The minimal launch surface sends this route home: the
// incorporation copy below is not yet filed, so it must not publish there.

const DESCRIPTION =
  "Philosophy, cooperative structure, and the people behind Signal to Noise Collective.";

interface BoardMember {
  readonly name: string;
  readonly role: string;
}

const BOARD_MEMBERS: readonly BoardMember[] = [
  {
    name: "Kevin Cook",
    role: "Executive Producer, Website Design and Development, Videography, Photography",
  },
  {
    name: "Doug Wooldridge",
    role: "Lead Engineer (Recording, Mixing, and Mastering), Audio and Podcast Production",
  },
  {
    name: "Madeline Cook",
    role: "Manager (Business, Press, and Booking), Artists and Repertoire",
  },
];

export const Route = createFileRoute("/about")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "About - S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "About - S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://s-nc.org/about" }],
  }),
  component: AboutPage,
});

function AboutPage(): React.ReactElement {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>What is S/NC?</h1>
        <p className={styles.lede}>
          Signal to Noise Collective is a cooperatively managed community of
          workers, artists, and supporters. It&apos;s the belief that we can
          build a more virtuous industry for creative arts, and a public
          experiment in how that might be accomplished.
        </p>
      </header>

      <div className={styles.body}>
        <WhatWeOffer />

        <section className={styles.section}>
          <h2>Philosophy</h2>
          <p>
            The driving force behind S/NC is the idea that artists deserve
            control and ownership of their work and its proceeds. Similarly,
            workers deserve to have a say in the governance of their working
            conditions and business practices, and to share in the fruits of
            their labor. Above all, humans deserve dignity and a right to
            equitable outcomes in life.
          </p>
          <p>
            We believe that by removing extractive middle-men from the equation
            we can connect artists to their fans without treating attention as
            an additional product to be harvested and sold.
          </p>
          <p>
            These are lofty goals! The bottom line is that we consider financial
            sustainability in service of environmental stewardship and gainful
            labor, not the other way around, and intend to succeed or fail on
            those merits.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Cooperative Structure</h2>
          <p>
            Signal to Noise Collective is incorporated in Colorado as a Limited
            Cooperative Association (LCA) and Public Benefit Corporation (PBC).
            By definition, this means a handful of things that cannot be
            stripped from our core identity:
          </p>
          <ul className={styles.list}>
            <li>
              <strong>Member profit allocation:</strong> In a net income year,
              at least 50% of profits must be allocated to cooperative members
              in the form of cash payouts or internal capital accounts (which
              function similarly to a pension in practice). This allows us to
              theoretically take on investor members with structured returns,
              ensuring they will never take precedence in profits or voting.
            </li>
            <li>
              <strong>Member-elected board:</strong> The majority of the board
              of directors will always be elected from cooperative membership.
              This means that our operations are governed by the workers and
              artists who patronize the cooperative with their labor and
              creativity.
            </li>
            <li>
              <strong>One Member, One Vote:</strong> Changes to the bylaws can
              only be made by the rank and file.
            </li>
            <li>
              <strong>Public benefit mandate:</strong> Our board has a mandated
              fiduciary duty to balance profit with our stated mission. S/NC
              benefits the public by providing community access to music and
              art, and to the means of creating them.
            </li>
          </ul>
          <p>
            The bylaws outline S/NC as a multi-stakeholder cooperative of voting
            worker members and creator members, with the option of non-voting
            investor members. In practice, we&apos;re currently a bootstrapped
            startup with a big dream, and this structure gives us the ability to
            bring additional members into the fold and grow sustainably.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Personnel</h2>
          <p>
            Co-founders and board of directors: Kevin Cook, Doug Wooldridge, and
            Madeline Cook.
          </p>
          <ul className={styles.peopleList}>
            {BOARD_MEMBERS.map((member) => (
              <li key={member.name} className={styles.personCard}>
                <span className={styles.personName}>{member.name}</span>
                <span className={styles.personRole}>{member.role}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section}>
          <h2>Further Reading</h2>
          <ul className={styles.readingList}>
            <li className={styles.readingItem}>
              <Link to="/emissions" className={styles.readingLink}>
                Emissions
              </Link>
              <span className={styles.readingDescription}>
                Our carbon footprint commitments and ledger.
              </span>
            </li>
            <li className={styles.readingItem}>
              <Link to="/privacy" className={styles.readingLink}>
                Privacy Policy
              </Link>
              <span className={styles.readingDescription}>
                What we collect, what we don&apos;t, and how we steward your
                data.
              </span>
            </li>
            <li className={styles.readingItem}>
              <Link to="/studio" className={styles.readingLink}>
                S/NC Studio
              </Link>
              <span className={styles.readingDescription}>
                Recording, mixing, mastering, audio and video production, and
                client inquiries.
              </span>
            </li>
          </ul>
          <p className={styles.contactNote}>
            General inquiries:{" "}
            <a href="mailto:info@s-nc.org">info@s-nc.org</a>
          </p>
        </section>
      </div>
    </main>
  );
}
