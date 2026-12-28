import { createFileRoute, Link } from "@tanstack/react-router";
import type React from "react";

import { MINIMUM_ACCOUNT_AGE, TERMS_OF_SERVICE_VERSION } from "@snc/shared/account-policy-constants";

import { siteUrl } from "../lib/site-url.js";
import styles from "./terms.module.css";

const DESCRIPTION =
  "The terms for using S/NC, including account eligibility, acceptable use, creator responsibility, copyright notices, and governing law.";
const CONTACT_EMAIL = "admin@s-nc.org";

// This standing page deliberately has no launch-mode guard. Account rules and visitor rights
// remain available on both launch surfaces, beside /privacy and /accessibility.
export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service - S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Terms of Service - S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: `${siteUrl()}/terms` }],
  }),
  component: TermsPage,
});

/** The public terms for visiting S/NC, holding an account, and publishing creator content. */
function TermsPage(): React.ReactElement {
  return (
    <article className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>Terms of Service</h1>
        <p className={styles.statement}>
          These terms set the shared ground rules for using Signal to Noise Collective. They
          protect the people who create, watch, listen, and take part here, while keeping public
          browsing open and account responsibilities clear.
        </p>
      </header>

      <div className={styles.body}>
        <section className={styles.section}>
          <h2>Using S/NC</h2>
          <p>
            You may browse public pages and creator content without an account. An account lets
            you use member and creator features. You are responsible for your account, for keeping
            your credentials secure, and for activity that occurs through it. Tell us promptly if
            you believe someone else has accessed it.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Account eligibility</h2>
          <p>
            Today, you must be at least {MINIMUM_ACCOUNT_AGE} years old to create or hold an S/NC
            account. Registration asks you to confirm that you meet this requirement and agree to
            these terms. We do not collect or store your date of birth.
          </p>
          <p>
            A parent or guardian who believes a minor holds an account under this policy should
            email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We will promptly remove
            any account held by someone who does not meet the current age requirement.
          </p>
          <p>
            If S/NC later welcomes account holders aged 13 or older, those accounts will require
            parent or guardian permission and supervision. We will update these terms and the
            registration flow before making that change.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Acceptable use</h2>
          <p>
            Use S/NC in ways that respect other people, creators, and the cooperative services we
            share. You must not use the platform to:
          </p>
          <ul className={styles.list}>
            <li>Break the law, violate someone&apos;s rights, or publish content you have no right to use.</li>
            <li>Harass, threaten, exploit, or endanger another person.</li>
            <li>Distribute malware, send spam, or attempt to disrupt or gain unauthorized access to accounts, systems, or streams.</li>
            <li>Misrepresent your identity, scrape personal data, or use the platform for unsolicited advertising.</li>
          </ul>
          <p>
            We may limit access, remove content, or suspend an account when needed to enforce these
            rules, protect someone, comply with the law, or keep the service operating. We aim to be
            proportionate and to explain the action when we can.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Creator content and responsibility</h2>
          <p>
            Creators retain ownership of the work they upload. You give S/NC the limited permission
            needed to host, process, reproduce, and present that work through the features you
            choose, including streaming it to the audiences and destinations you select.
          </p>
          <p>
            You are responsible for your content and for securing the rights, permissions, and
            releases it requires. That includes music, video, images, performances, and material
            contributed by other people. Uploading content does not transfer responsibility for it
            to S/NC.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Copyright and repeat infringers</h2>
          <p>
            Copyright owners or their authorized agents may send a notice to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Identify the protected work,
            the material at issue and where it appears, your contact details, and the basis for your
            authority to act. Include a good-faith statement that the use is not authorized by the
            copyright owner, its agent, or the law, and a statement, under penalty of perjury, that
            the notice is accurate, with your physical or electronic signature.
          </p>
          <p>
            We may remove or disable access to material identified in a valid notice and tell the
            affected account holder. This notice process is designed for activation under the
            Digital Millennium Copyright Act, 17 U.S.C. §512. Our{" "}
            <Link to="/dmca">Copyright &amp; DMCA Policy</Link> provides the designated-agent
            status, complete notice and counter-notice requirements, restoration timeline, and
            repeat-infringer procedure. S/NC terminates the accounts of repeat infringers in
            appropriate circumstances.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Governing law</h2>
          <p>
            Colorado law governs these terms, without regard to conflict-of-law rules. Applicable
            United States federal law also applies.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Changes and contact</h2>
          <p>
            We will update this page and its version when these terms change. Material changes will
            be communicated to affected account holders. Questions about these terms, an account,
            or a copyright notice can be sent to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Our{" "}
            <Link to="/privacy">Privacy Policy</Link> explains how we handle personal information.
          </p>
        </section>
      </div>

      <p className={styles.versionNote}>Terms version: {TERMS_OF_SERVICE_VERSION}</p>
    </article>
  );
}
