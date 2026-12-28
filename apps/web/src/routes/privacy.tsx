import { useState } from "react";
import type React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";
import { MINIMUM_ACCOUNT_AGE } from "@snc/shared/account-policy-constants";

import { Button } from "../components/ui/button.js";
import { resetLocalPreferences } from "../lib/local-preferences.js";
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
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");

  const handleResetLocalPreferences = (): void => {
    setResetMessage("");
    setResetError("");
    try {
      resetLocalPreferences();
      setResetMessage(
        "Local preferences reset. Your theme now follows your system setting, and any Founder draft has been cleared.",
      );
    } catch {
      setResetError("Your browser blocked the reset. Check its site-storage permissions and try again.");
    }
  };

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
              with). Registration also records your confirmation that you are at least{" "}
              {MINIMUM_ACCOUNT_AGE} years old and agree to the Terms of Service, with the
              applicable policy and text versions. We never collect or store your date of birth.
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
          <h2>Your local preferences</h2>
          <p>
            You can remove the theme preference and any pending Founder checkout draft from this
            browser with one click. This does not change your account or clear strictly-necessary
            sign-in cookies.
          </p>
          <div className={styles.resetControls}>
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetLocalPreferences}
            >
              Reset local preferences
            </Button>
            <p className={styles.resetStatus} role="status" aria-live="polite">
              {resetMessage}
            </p>
            {resetError && (
              <p className={styles.resetError} role="alert">
                {resetError}
              </p>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <h2>What we do not do</h2>
          <p>
            We do not sell or rent your personal information. We do not use it for targeted
            advertising, and we do not sell or share it for cross-context behavioral advertising.
            We do not run third-party advertising trackers. Information is only shared with the
            infrastructure, email delivery, or payment providers strictly required to operate the
            services you choose to use.
          </p>
          <p>
            A browser Global Privacy Control signal (<code>Sec-GPC: 1</code>) requires no separate
            opt-out toggle on S/NC. We honor it by default because we do not sell personal data or
            share it for cross-context behavioral advertising in the first place.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Service providers and subprocessors</h2>
          <p>Only the providers needed for a service you use receive the relevant information:</p>
          <ul className={styles.list}>
            <li>
              <strong>Hosting and DNS infrastructure:</strong> S/NC&apos;s hosting providers process
              account records, content, and request metadata needed to serve and protect the platform.
              DNS providers handle domain resolution and its associated technical request metadata.
            </li>
            <li>
              <strong>SMTP relay:</strong> Our transactional email relay receives recipient details
              and message content for sign-in, password reset, confirmations, reminders, and opt-in
              updates. Mailpit is used only in local development and never receives production mail.
            </li>
            <li>
              <strong>Stripe:</strong> When you choose a paid subscription or Founder contribution,
              Stripe processes the payment and related customer identifiers. S/NC never receives raw
              card numbers.
            </li>
            <li>
              <strong>Shopify:</strong> When the merchandise store is enabled and you use it,
              Shopify processes its storefront and checkout data.
            </li>
            <li>
              <strong>Optional sign-in providers:</strong> Google, Apple, or Twitch receives sign-in
              information only when you choose that provider. A Mastodon instance you choose receives
              the requests needed for its sign-in flow. Linking or signing in with one is always your
              choice.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>Retention, choices, and deletion</h2>
          <p>Retention depends on the record and the service it supports:</p>
          <ul className={styles.list}>
            <li>
              <strong>Accounts, consent, follows, and creator records:</strong> Kept until the
              relevant account, subscriber, creator profile, or consent subject is deleted. Account
              deletion cascades to its sessions, consent records, follows, and memberships.
            </li>
            <li>
              <strong>Authentication records:</strong> Expired sessions and verification rows are
              deleted daily at 04:00. One-time sign-in and reset codes expire after 10 minutes.
            </li>
            <li>
              <strong>Mailing list:</strong> Pending signups whose latest confirmation email, or
              legacy creation time, is over 48 hours old are deleted daily at 04:00. Unsubscribed
              records and their consent history are deleted daily once the unsubscribe timestamp is
              over 90 days old. Active records remain until deletion; unsubscribing changes status
              and starts the 90-day retention window rather than immediately erasing the record.
            </li>
            <li>
              <strong>Studio inquiries and invitations:</strong> Non-archived inquiries remain until
              admin deletion. Archived inquiries whose last update is over 365 days old are deleted
              daily at 04:00. Invitations are usable for 7 days; invite rows whose expiry is over 30
              days past are deleted daily at 04:00, while unexpired and recently expired rows remain.
              Invite rows are also deleted with the inviting account.
            </li>
            <li>
              <strong>Payments:</strong> Subscription and supporter records remain until account
              deletion. Contribution-ledger entries then remain as anonymized financial history with
              the account reference removed.
            </li>
            <li>
              <strong>Content, chat, calendar, and reminders:</strong> Kept until the relevant
              content, account, room, event, or creator profile is deleted. Soft-deleted content rows
              are reviewed annually after their media is removed.
            </li>
            <li>
              <strong>Notification jobs:</strong> Completed notification-send jobs are deleted after
              30 days. Photo dead-letter jobs also use 30 days; other configured job queues use 7
              days.
            </li>
            <li>
              <strong>Operational logs:</strong> Caddy access logs rotate by size, with about 500
              MiB kept. API and web journals follow host policy, size-based by default, with a
              90-day retention limit to set on production hosts; PostgreSQL error logs use the same
              90-day limit.
            </li>
            <li>
              <strong>Privacy requests and backups:</strong> Colorado privacy-request records are
              kept for at least 24 months, while request-verification data is deleted as soon as the
              request is handled. Backups expire after 14 days on-host and 90 days off-host.
            </li>
          </ul>
          <p>
            You can unsubscribe from any email with one click (no sign-in required), adjust your
            notification settings anytime in{" "}
            <Link to="/settings/notifications">Notification Settings</Link>, or use{" "}
            <Link to="/settings">Settings → Privacy &amp; Data</Link> to download your JSON export
            or delete your account. Email-keyed mailing-list and Studio inquiry records are covered
            by self-service only when your account email is verified. Email{" "}
            <a href="mailto:admin@s-nc.org">admin@s-nc.org</a> for unverified-email records,
            non-account requests, corrections, or other privacy appeals.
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
