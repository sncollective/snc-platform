import type React from "react";

import { STUDIO_SERVICE_LABELS } from "@snc/shared";
import type { StudioService } from "@snc/shared";

import styles from "./studio-service-section.module.css";

// ── Private Constants ──

const SERVICE_DETAILS: Record<
  StudioService,
  {
    description: string;
    features: readonly string[];
    rateRange: string;
  }
> = {
  recording: {
    description:
      "Professional recording in our acoustically treated live room and control room. Suitable for bands, solo artists, voiceover, and session work.",
    features: [
      "Live room + isolated control room",
      "Multi-track recording",
      "Basic mixing included",
      "Bring your own engineer or use ours",
    ],
    rateRange: "From $30/hr",
  },
  podcast: {
    description:
      "Dedicated podcast production setup with quality microphones, acoustic treatment, and post-production support.",
    features: [
      "Multi-mic setup for interviews",
      "Remote guest recording capability",
      "Editing and post-production available",
      "Recurring retainer packages",
    ],
    rateRange: "From $25/hr",
  },
  "live-field": {
    description:
      "On-location audio and video capture for live shows, sessions, and community events.",
    features: [
      "Multi-track live audio capture",
      "Multi-camera video recording available",
      "Post-production mixing and editing",
      "Tailored to venue and ensemble size",
    ],
    rateRange: "Custom quote",
  },
};

// ── Public Types ──

export interface StudioServiceSectionProps {
  readonly service: StudioService;
}

// ── Public API ──

export function StudioServiceSection({
  service,
}: StudioServiceSectionProps): React.ReactElement {
  const label = STUDIO_SERVICE_LABELS[service];
  const details = SERVICE_DETAILS[service];

  return (
    <section className={styles.section} id={`service-${service}`}>
      <h2 className={styles.heading}>{label}</h2>
      <p className={styles.description}>{details.description}</p>
      <ul className={styles.features}>
        {details.features.map((feature) => (
          <li key={feature} className={styles.feature}>
            {feature}
          </li>
        ))}
      </ul>
      <p className={styles.rate}>{details.rateRange}</p>
    </section>
  );
}
