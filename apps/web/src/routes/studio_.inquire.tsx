import { createFileRoute, Link } from "@tanstack/react-router";
import type React from "react";
import newsreaderWoff2 from "@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url";

import type { StudioConfigResponse } from "@snc/shared";

import { StudioInquiryForm } from "../components/studio/studio-inquiry-form.js";
import { STUDIO_INQUIRY_COPY as COPY } from "../components/studio/studio-inquiry-copy.js";
import { fetchApiServer } from "../lib/api-server.js";
import { isMinimalLaunchMode } from "../lib/config.js";
import { siteUrl } from "../lib/site-url.js";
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
    const canonicalUrl = `${siteUrl()}/studio/inquire`;
    const studioOgImage = `${siteUrl()}/og/studio.png`;
    return {
      meta: [
        { title: COPY.page.title },
        { name: "description", content: COPY.page.description },
        { property: "og:title", content: COPY.page.title },
        { property: "og:description", content: COPY.page.description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonicalUrl },
        { property: "og:image", content: studioOgImage },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: COPY.page.title },
        { name: "twitter:description", content: COPY.page.description },
        { name: "twitter:image", content: studioOgImage },
      ],
      // Set in Newsreader throughout, like the Studio page it belongs to; the preload avoids a
      // flash of fallback type before the stylesheet's @font-face arrives.
      links: [
        { rel: "preload", href: newsreaderWoff2, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
        { rel: "canonical", href: canonicalUrl },
      ],
    };
  },
  component: StudioInquirePage,
});

/**
 * The intake page. On the full platform a back link returns to the Studio page, which on a phone
 * sits inside the overflow sheet of the bottom tab bar; the minimal launch surface has no Studio
 * page to return to (it redirects here), so the link is omitted there.
 */
function StudioInquirePage(): React.ReactElement {
  const config = Route.useLoaderData();
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        {!isMinimalLaunchMode() && (
          <Link to="/studio" className={styles.backLink}>
            ← Back to S/NC Studio
          </Link>
        )}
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
