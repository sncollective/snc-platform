import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowRight, ChevronRight } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { clsx } from "clsx/lite";

import { ABOUT_COPY, type BoardMember } from "../components/about/about-copy.js";
import { WhatWeOffer } from "../components/about/what-we-offer.js";
import {
  CollapsibleContent,
  CollapsibleIndicator,
  CollapsibleRoot,
  CollapsibleTrigger,
} from "../components/ui/collapsible.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";
import { getInitials } from "../lib/format.js";
import { siteUrl } from "../lib/site-url.js";
import buttonStyles from "../styles/button.module.css";
import styles from "./about.module.css";

// ── Standing copy page ────────────────────────────────────────────────────────
// Full-platform prose page covering S/NC's philosophy, cooperative structure,
// personnel, and links to deeper policies. All visitor-facing copy lives in
// `components/about/about-copy.ts`. The minimal launch surface sends this route
// home: the incorporation copy is not yet filed, so it must not publish there.

function PersonCard({ member }: { readonly member: BoardMember }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const hasBio = Boolean(member.bio && member.bio.length > 0);

  return (
    <li className={styles.personCard}>
      <div className={styles.personHeader}>
        <div className={styles.personAvatar}>
          {member.avatar ? (
            <picture>
              <source srcSet={member.avatar.webp} type="image/webp" />
              <img
                src={member.avatar.jpg}
                alt={member.avatar.alt}
                width={64}
                height={64}
                loading="lazy"
                decoding="async"
                className={styles.personAvatarImage}
              />
            </picture>
          ) : (
            <span className={styles.personAvatarFallback} aria-hidden="true">
              {getInitials(member.name)}
            </span>
          )}
        </div>
        <div className={styles.personIdentity}>
          <span className={styles.personName}>{member.name}</span>
          <span className={styles.personRole}>{member.role}</span>
        </div>
      </div>
      {hasBio && member.bio && (
        <CollapsibleRoot
          open={open}
          onOpenChange={(details) => setOpen(details.open)}
        >
          <CollapsibleTrigger
            className={styles.bioTrigger}
            aria-label={
              open ? `Hide bio for ${member.name}` : `Read bio for ${member.name}`
            }
          >
            <CollapsibleIndicator>
              <ChevronRight size={16} aria-hidden="true" />
            </CollapsibleIndicator>
            <span>{open ? "Hide bio" : "Read bio"}</span>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className={styles.personBio}>
              {member.bio.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
              {member.contact && (
                <p className={styles.personContact}>
                  {member.contact.prefix}
                  <a href={`mailto:${member.contact.email}`}>
                    {member.contact.email}
                  </a>
                  .
                </p>
              )}
            </div>
          </CollapsibleContent>
        </CollapsibleRoot>
      )}
    </li>
  );
}

export const Route = createFileRoute("/about")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: ABOUT_COPY.meta.title },
      { name: "description", content: ABOUT_COPY.meta.description },
      { property: "og:title", content: ABOUT_COPY.meta.title },
      { property: "og:description", content: ABOUT_COPY.meta.description },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: `${siteUrl()}/about` }],
  }),
  component: AboutPage,
});

function AboutPage(): React.ReactElement {
  return (
    <article className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>{ABOUT_COPY.hero.heading}</h1>
        <p className={styles.lede}>{ABOUT_COPY.hero.lede}</p>
      </header>

      <div className={styles.body}>
        <WhatWeOffer />

        <aside
          className={styles.studioStrip}
          aria-label={ABOUT_COPY.studioStrip.ariaLabel}
        >
          <p className={styles.studioStripText}>{ABOUT_COPY.studioStrip.text}</p>
          <Link to={ABOUT_COPY.studioStrip.to} className={styles.studioStripLink}>
            {ABOUT_COPY.studioStrip.ctaLabel}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </aside>

        <section className={styles.section}>
          <h2>{ABOUT_COPY.philosophy.heading}</h2>
          {ABOUT_COPY.philosophy.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>

        <section className={styles.section}>
          <h2>{ABOUT_COPY.cooperativeStructure.heading}</h2>
          <p>{ABOUT_COPY.cooperativeStructure.intro}</p>
          <ul className={styles.list}>
            {ABOUT_COPY.cooperativeStructure.principles.map((principle) => (
              <li key={principle.title}>
                <strong>{principle.title}</strong> {principle.body}
              </li>
            ))}
          </ul>
          <p>{ABOUT_COPY.cooperativeStructure.closing}</p>
        </section>

        <section className={styles.section}>
          <h2>{ABOUT_COPY.personnel.heading}</h2>
          <p>{ABOUT_COPY.personnel.intro}</p>
          <ul className={styles.peopleList}>
            {ABOUT_COPY.personnel.members.map((member) => (
              <PersonCard key={member.name} member={member} />
            ))}
          </ul>
        </section>

        <section
          className={styles.studioCallout}
          aria-labelledby="about-studio-callout-heading"
        >
          <h2 id="about-studio-callout-heading">
            {ABOUT_COPY.studioCallout.heading}
          </h2>
          <p>{ABOUT_COPY.studioCallout.body}</p>
          <div className={styles.studioCalloutActions}>
            <Link
              to={ABOUT_COPY.studioCallout.primaryCta.to}
              className={clsx(
                buttonStyles.primaryButtonLink,
                styles.studioCalloutButton,
              )}
            >
              {ABOUT_COPY.studioCallout.primaryCta.label}
            </Link>
            {isFeatureEnabled("booking") && (
              <Link
                to={ABOUT_COPY.studioCallout.secondaryCta.to}
                className={styles.studioCalloutSecondaryLink}
              >
                {ABOUT_COPY.studioCallout.secondaryCta.label}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <h2>{ABOUT_COPY.furtherReading.heading}</h2>
          <ul className={styles.readingList}>
            {ABOUT_COPY.furtherReading.items.map((item) => (
              <li key={item.to} className={styles.readingItem}>
                <Link to={item.to} className={styles.readingLink}>
                  {item.label}
                </Link>
                <span className={styles.readingDescription}>
                  {item.description}
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.contactNote}>
            {ABOUT_COPY.furtherReading.contactPrefix}
            <a href={`mailto:${ABOUT_COPY.furtherReading.contactEmail}`}>
              {ABOUT_COPY.furtherReading.contactEmail}
            </a>
          </p>
        </section>
      </div>
    </article>
  );
}
