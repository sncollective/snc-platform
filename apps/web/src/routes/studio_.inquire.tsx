import { createFileRoute } from "@tanstack/react-router";
import type React from "react";

import type { StudioConfigResponse } from "@snc/shared";

import { StudioInquiryForm } from "../components/studio/studio-inquiry-form.js";
import { STUDIO_INQUIRY_COPY as COPY } from "../components/studio/studio-inquiry-copy.js";
import { fetchApiServer } from "../lib/api-server.js";
import styles from "./studio-inquire.module.css";

export const Route = createFileRoute("/studio_/inquire")({
  loader: async (): Promise<StudioConfigResponse> => {
    try {
      return await fetchApiServer({ data: "/api/studio/config" }) as StudioConfigResponse;
    } catch {
      return { freeDemoEnabled: true };
    }
  },
  head: () => {
    const siteUrl = import.meta.env.VITE_SITE_URL ?? "https://snc.coop";
    const canonicalUrl = `${siteUrl}/studio/inquire`;
    return {
      meta: [
        { title: COPY.page.title },
        { name: "description", content: COPY.page.description },
        { property: "og:title", content: COPY.page.title },
        { property: "og:description", content: COPY.page.description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonicalUrl },
        { name: "twitter:card", content: "summary" },
        { name: "twitter:title", content: COPY.page.title },
        { name: "twitter:description", content: COPY.page.description },
      ],
      links: [{ rel: "canonical", href: canonicalUrl }],
    };
  },
  component: StudioInquirePage,
});

function StudioInquirePage(): React.ReactElement {
  const config = Route.useLoaderData();
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.heading}>{COPY.page.heading}</h1>
        {COPY.page.preamble.map((paragraph) => (
          <p key={paragraph} className={styles.preamble}>{paragraph}</p>
        ))}
      </header>
      <StudioInquiryForm
        freeDemoEnabled={config?.freeDemoEnabled ?? true}
        headingLevel="h2"
        showHeading={false}
      />
    </div>
  );
}
