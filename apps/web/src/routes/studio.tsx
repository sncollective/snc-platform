import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import type React from "react";
import newsreaderWoff2 from "@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url";

import type { StudioConfigResponse } from "@snc/shared";

import { ComingSoon } from "../components/coming-soon/coming-soon.js";
import { StudioEquipment } from "../components/studio/studio-equipment.js";
import { StudioHero } from "../components/studio/studio-hero.js";
import { STUDIO_INQUIRY_COPY } from "../components/studio/studio-inquiry-copy.js";
import { STUDIO_PHOTO_SLIDES } from "../components/studio/studio-page-content.js";
import { StudioPhotoCarousel } from "../components/studio/studio-photo-carousel.js";
import { StudioPhilosophy } from "../components/studio/studio-philosophy.js";
import { StudioSelectedWork } from "../components/studio/studio-selected-work.js";
import { StudioServiceSection } from "../components/studio/studio-service-section.js";
import { StudioSessionSteps } from "../components/studio/studio-session-steps.js";
import { StudioTeam } from "../components/studio/studio-team.js";
import { fetchApiServer } from "../lib/api-server.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";
import { siteUrl } from "../lib/site-url.js";
import styles from "./studio.module.css";

export const Route = createFileRoute("/studio")({
  beforeLoad: () => {
    // The inquiry form is the live Studio surface; the marketing page waits for the full platform.
    if (isMinimalLaunchMode()) throw redirect({ to: "/studio/inquire" });
  },
  loader: async (): Promise<StudioConfigResponse> => {
    try {
      return await fetchApiServer({ data: "/api/studio/config" }) as StudioConfigResponse;
    } catch {
      return { freeDemoEnabled: true };
    }
  },
  head: () => {
    const studioOgImage = `${siteUrl()}/og/studio.png`;
    const canonicalUrl = `${siteUrl()}/studio`;
    return {
      meta: [
        { title: "Studio - S/NC" },
        { name: "description", content: "Recording, mixing, mastering, audio & video production, and live field recording at S/NC Studio." },
        { property: "og:title", content: "S/NC Studio" },
        { property: "og:description", content: "Recording, mixing, mastering, audio & video production, and live field recording at S/NC Studio." },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonicalUrl },
        { property: "og:image", content: studioOgImage },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "S/NC Studio" },
        { name: "twitter:image", content: studioOgImage },
      ],
      // The Studio page is set in Newsreader from its first line: preloading the latin face avoids a
      // flash of fallback type while the stylesheet's @font-face is still being fetched.
      links: [
        { rel: "preload", href: newsreaderWoff2, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
        { rel: "canonical", href: canonicalUrl },
      ],
    };
  },
  component: StudioPage,
});

function StudioPage(): React.ReactElement {
  // Loader data resolves before the feature guard so the hook order never changes.
  const config = Route.useLoaderData();
  const freeDemoEnabled = config?.freeDemoEnabled ?? true;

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
      <StudioHero freeDemoEnabled={freeDemoEnabled} />
      <div className={styles.sections}>
        <StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />
        <StudioServiceSection />
        <StudioPhilosophy />
        <StudioSessionSteps />
        <StudioSelectedWork />
        <StudioEquipment />
        <StudioTeam />
      </div>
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
