import { createFileRoute } from "@tanstack/react-router";
import type React from "react";

import {
  DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS,
  DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS,
  DMCA_PENDING_AGENT_CONFIG,
  DMCA_REPEAT_INFRINGER_THRESHOLD,
  DMCA_REPEAT_INFRINGER_WINDOW_DAYS,
} from "@snc/shared/dmca-constants";
import type { DmcaAgentConfigResponse } from "@snc/shared/dmca";

import { fetchApiServer } from "../lib/api-server.js";
import { siteUrl } from "../lib/site-url.js";
import styles from "./dmca.module.css";

const TITLE = "Copyright & DMCA Policy - S/NC";

// This standing legal page deliberately has no launch-mode guard: designated-agent and
// counter-notice instructions remain available in both full and minimal launch modes.
export const Route = createFileRoute("/dmca")({
  loader: async (): Promise<DmcaAgentConfigResponse> => {
    try {
      return await fetchApiServer({ data: "/api/legal/dmca" }) as DmcaAgentConfigResponse;
    } catch {
      return { ...DMCA_PENDING_AGENT_CONFIG };
    }
  },
  head: ({ loaderData }) => {
    const description = loaderData?.registrationPending === false
      ? "Contact S/NC's designated copyright agent and learn the DMCA notice, counter-notice, restoration, and repeat-infringer procedures."
      : "Read S/NC's DMCA notice, counter-notice, restoration, and repeat-infringer procedures while designated-agent registration is pending.";
    return {
      meta: [
        { title: TITLE },
        { name: "description", content: description },
        { property: "og:title", content: TITLE },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
      ],
      links: [{ rel: "canonical", href: `${siteUrl()}/dmca` }],
    };
  },
  component: DmcaPage,
});

function DmcaPage(): React.ReactElement {
  const config = Route.useLoaderData() ?? DMCA_PENDING_AGENT_CONFIG;
  const contactEmail = config.agent?.email ?? config.fallbackEmail;

  return (
    <article className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>Copyright &amp; DMCA Policy</h1>
        <p className={styles.statement}>
          S/NC respects creators&apos; rights and provides a clear process for reporting copyright
          infringement, answering a takedown, and restoring material when the law permits.
        </p>
      </header>

      <div className={styles.body}>
        <section className={styles.section} aria-labelledby="dmca-agent-heading">
          <h2 id="dmca-agent-heading">Designated Copyright Agent</h2>
          {config.registrationPending || !config.agent ? (
            <div className={styles.notice}>
              <p>
                Our designated-agent registration with the U.S. Copyright Office is pending.
                Until registration is complete, send copyright inquiries and notices to{" "}
                <a href={`mailto:${config.fallbackEmail}`}>{config.fallbackEmail}</a>.
              </p>
            </div>
          ) : (
            <address className={styles.agent}>
              <strong>{config.agent.name}</strong>
              <span className={styles.address}>{config.agent.address}</span>
              <a href={`mailto:${config.agent.email}`}>{config.agent.email}</a>
              {config.agent.phone && <a href={`tel:${config.agent.phone}`}>{config.agent.phone}</a>}
            </address>
          )}
          <p>
            Notices and counter-notices may be sent to{" "}
            <a href={`mailto:${contactEmail}`}>{contactEmail}</a>. This page provides process
            information, not legal advice.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="copyright-notice-heading">
          <h2 id="copyright-notice-heading">Filing a Copyright Notice</h2>
          <p>
            A notice under 17 U.S.C. §512(c)(3)(A) must include all six of these elements.
            Incomplete notices may not be actionable.
          </p>
          <ol className={styles.list}>
            <li>A physical or electronic signature of the copyright owner or a person authorized to act for the owner.</li>
            <li>Identification of the copyrighted work claimed to be infringed, or a representative list for multiple works at one site.</li>
            <li>Identification of the material claimed to be infringing, with its specific URL or other location sufficient for S/NC to find it.</li>
            <li>Your name, mailing address, telephone number, and email address, so S/NC can contact you.</li>
            <li>A statement that you have a good-faith belief that the use is not authorized by the copyright owner, its agent, or the law.</li>
            <li>A statement that the notice is accurate and, under penalty of perjury, that you are authorized to act for the copyright owner.</li>
          </ol>
          <p>
            When a valid notice identifies specific material, S/NC may expeditiously disable access
            to that material, notify the affected uploader or creator, and record a strike.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="counter-notice-heading">
          <h2 id="counter-notice-heading">Submitting a Counter-Notification</h2>
          <p>
            If your material was disabled by mistake or misidentification, a counter-notification
            under 17 U.S.C. §512(g)(3) must include all four of these elements.
          </p>
          <ol className={styles.list}>
            <li>Your physical or electronic signature.</li>
            <li>Identification of the material that was removed or disabled and the URL or location where it appeared before removal.</li>
            <li>A statement under penalty of perjury that you have a good-faith belief the material was removed or disabled because of mistake or misidentification.</li>
            <li>Your name, address, and telephone number; consent to the jurisdiction of the federal district court for your address (or, outside the United States, any judicial district where S/NC may be found); and a statement that you will accept service of process from the original claimant.</li>
          </ol>
          <p>
            S/NC forwards an effective counter-notification to the original claimant. Unless the
            claimant reports a court action seeking to restrain the material, S/NC tracks restoration
            no earlier than {config.counterNoticeMinBusinessDays ?? DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS} and
            no later than {config.counterNoticeMaxBusinessDays ?? DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS} U.S.
            federal business days after receipt. The business-day calendar uses America/New_York
            (Eastern Time), excludes the receipt day, and skips weekends and federal holidays.
            A documented claimant withdrawal or court resolution may provide a different lawful
            basis for resolution.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="repeat-infringer-heading">
          <h2 id="repeat-infringer-heading">Repeat-Infringer Policy</h2>
          <p>
            S/NC records a strike when a valid takedown executes. The strike is automatically
            retracted if the material is restored through the counter-notice process or because the
            claimant withdraws the complaint. A strike may also be retracted by an administrator
            when the record shows that it was issued in error or the dispute has been resolved.
          </p>
          <p>
            {config.repeatInfringerThreshold ?? DMCA_REPEAT_INFRINGER_THRESHOLD} active strikes on
            a creator profile within a rolling {config.repeatInfringerWindowDays ?? DMCA_REPEAT_INFRINGER_WINDOW_DAYS}-day
            window automatically deactivate that creator profile. Reinstatement requires
            administrator review; retracting a strike does not automatically reactivate a profile.
            Accounts accumulating {config.repeatInfringerThreshold ?? DMCA_REPEAT_INFRINGER_THRESHOLD} active
            strikes across profiles are reviewed by administrators for termination in appropriate
            circumstances. S/NC may also act sooner where the law or platform safety requires it.
          </p>
        </section>
      </div>
    </article>
  );
}
