import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import type React from "react";

import { STUDIO_SERVICES } from "@snc/shared";

import { ComingSoon } from "../components/coming-soon/coming-soon.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";
import { StudioHero } from "../components/studio/studio-hero.js";
import { StudioServiceSection } from "../components/studio/studio-service-section.js";
import { StudioEquipment } from "../components/studio/studio-equipment.js";
import { STUDIO_INQUIRY_COPY } from "../components/studio/studio-inquiry-copy.js";
import styles from "./studio.module.css";

export const Route = createFileRoute("/studio")({
  beforeLoad: () => {
    // The inquiry form is the live Studio surface; the marketing page waits for the full platform.
    if (isMinimalLaunchMode()) throw redirect({ to: "/studio/inquire" });
  },
  head: () => {
    const siteUrl = (import.meta.env.VITE_SITE_URL ?? "https://s-nc.org").replace(/\/+$/, "");
    const studioOgImage = `${siteUrl}/og/studio.png`;
    return {
      meta: [
        { title: "Studio - S/NC" },
        { name: "description", content: "Recording, mixing, mastering, audio & video production, and live field recording at S/NC Studio." },
        { property: "og:title", content: "S/NC Studio" },
        { property: "og:description", content: "Recording, mixing, mastering, audio & video production, and live field recording at S/NC Studio." },
        { property: "og:type", content: "website" },
        { property: "og:image", content: studioOgImage },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "S/NC Studio" },
        { name: "twitter:image", content: studioOgImage },
      ],
      links: [{ rel: "canonical", href: "https://s-nc.org/studio" }],
    };
  },
  component: StudioPage,
});

function StudioPage(): React.ReactElement {
  if (!isFeatureEnabled("booking")) {
    return (
      <ComingSoon
        feature="booking"
        cta={{ to: "/studio/inquire", label: "Submit a Studio inquiry" }}
      />
    );
  }

  return (
    <div className={styles.studioPage}>
      <div className={styles.heroFrame}>
        <StudioHero />
      </div>
      <div className={styles.sections}>
        {STUDIO_SERVICES.map((service) => (
          <StudioServiceSection key={service} service={service} />
        ))}
      </div>
      <StudioEquipment />
      <section className={styles.inquiryCta} aria-labelledby="studio-inquiry-cta-heading">
        <h2 id="studio-inquiry-cta-heading" className={styles.inquiryHeading}>
          {STUDIO_INQUIRY_COPY.heading}
        </h2>
        <p className={styles.inquiryIntro}>{STUDIO_INQUIRY_COPY.intro}</p>
        <Link to="/studio/inquire" className={styles.inquiryLink}>
          Submit a Studio inquiry
        </Link>
      </section>
    </div>
  );
}
