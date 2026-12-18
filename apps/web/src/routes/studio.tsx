import { createFileRoute } from "@tanstack/react-router";
import type React from "react";

import { STUDIO_SERVICES } from "@snc/shared";

import { ComingSoon } from "../components/coming-soon/coming-soon.js";
import { isFeatureEnabled } from "../lib/config.js";
import { StudioHero } from "../components/studio/studio-hero.js";
import { StudioServiceSection } from "../components/studio/studio-service-section.js";
import { StudioEquipment } from "../components/studio/studio-equipment.js";
import { StudioInquiryForm } from "../components/studio/studio-inquiry-form.js";
import styles from "./studio.module.css";

export const Route = createFileRoute("/studio")({
  head: () => ({
    meta: [
      { title: "Studio — S/NC" },
      { name: "description", content: "Book recording sessions at the S/NC studio." },
      { property: "og:title", content: "Studio — S/NC" },
      { property: "og:description", content: "Book recording sessions at the S/NC studio." },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://snc.coop/studio" }],
  }),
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
      <StudioInquiryForm />
    </div>
  );
}
