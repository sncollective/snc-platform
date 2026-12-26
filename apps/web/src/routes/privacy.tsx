import { createFileRoute, Link } from "@tanstack/react-router";
import type React from "react";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";

import { siteUrl } from "../lib/site-url.js";
import styles from "./privacy.module.css";

const DESCRIPTION =
  "How Signal to Noise Collective collects, uses, and protects your personal information.";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy - S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Privacy Policy - S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: `${siteUrl()}/privacy` }],
  }),
  component: PrivacyPage,
});

function PrivacyPage(): React.ReactElement {
  return (
    <article className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>Privacy Policy</h1>
        <div className={styles.statement}>
          <p>
            Signal to Noise Collective is attempting to cut out the middle-men in the
            funding, production, and support of creative projects. To that end, we want to
            provide dignity to artists and fans via direct and honest products and services
            without harvesting or selling data, or bombarding you with invasive ads and
            algorithmic dopamine. I&apos;ve spent my career in software protecting sensitive
            personal information, and I consider it a moral responsibility to steward your
            data responsibly so that you can trust your time on our platform. We only
            collect what&apos;s strictly necessary and opted-in to provide the platform and
            services.
          </p>
          <p className={styles.signature}>
            <strong>Kevin Cook</strong>, Co-founder and Executive Producer
          </p>
        </div>
      </header>

      <div className={styles.body}>
        <section className={styles.section}>
          <h2>What we collect</h2>
          <ul className={styles.list}>
            <li>
              <strong>Accounts:</strong> Your email address, display name, and sign-in
              credentials (hashed password or the OAuth provider you choose to sign in
              with).
            </li>
            <li>
              <strong>Cookies and browser storage:</strong> We only use strictly-necessary
              session cookies to keep you signed in. Functional browser storage remembers
              preferences such as your theme in <code>localStorage</code> and holds a Founder
              checkout draft in <code>sessionStorage</code> for up to 30 minutes. We do not use
              analytics, advertising, or third-party tracking cookies or storage.
            </li>
            <li>
              <strong>Creator follows and updates:</strong> Your email address, the
              creators and notifications you opt into, and a timestamped record of your
              consent and the policy version you agreed to.
            </li>
            <li>
              <strong>Mailing list:</strong> Your name, email address, and a timestamped record
              of your consent and unsubscribe history when you sign up for S/NC updates.
            </li>
            <li>
              <strong>Studio inquiries:</strong> The contact and project details you submit
              on the Studio Client Interest Form (name, email, optional phone number,
              preferred contact method, links, project notes, and optional newsletter
              opt-in) so our studio team can review and respond to your inquiry.
            </li>
            <li>
              <strong>Payments and merch (when enabled):</strong> Processed by Stripe
              (subscriptions) or Shopify (merchandise). S/NC stores only customer or
              subscription status identifiers, never raw payment card numbers.
            </li>
            <li>
              <strong>Server logs and session metadata:</strong> Standard web and API
              request/error logs (such as IP address, user-agent, and timestamp), plus the IP
              address and browser user-agent stored with your sign-in session, used strictly to
              keep services reliable, secure your account, and prevent abuse.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>What we do not do</h2>
          <p>
            We do not sell or rent your personal information, and we do not run third-party
            advertising trackers. Information is only shared with the infrastructure, email
            delivery, or payment providers strictly required to operate the services you
            choose to use.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Retention, choices, and deletion</h2>
          <p>
            We keep account, follow, mailing list, and studio inquiry records while your
            account, subscription, or inquiry is active, or until you ask us to remove them.
            You can
            unsubscribe from any email with one click (no sign-in required), adjust your
            notification settings anytime in{" "}
            <Link to="/settings/notifications">Notification Settings</Link>, or email{" "}
            <a href="mailto:admin@s-nc.org">admin@s-nc.org</a> to request a copy,
            correction, or deletion of your data (including Studio inquiries).
          </p>
        </section>

        <section className={styles.section}>
          <h2>Policy updates</h2>
          <p>
            If any part of this policy changes or we detect unintended behavior, we will
            promptly contact anyone affected.
          </p>
        </section>
      </div>

      <p className={styles.versionNote}>Policy version: {PRIVACY_POLICY_VERSION}</p>
    </article>
  );
}
