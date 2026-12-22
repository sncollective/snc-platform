import { Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import type React from "react";
import { useId } from "react";

import { STUDIO_TEAM } from "./studio-page-content.js";
import styles from "./studio-team.module.css";

// ── Public API ──

/**
 * Compact Studio team strip: one card per member, a direct `mailto:` link where the member
 * publishes one, and a link to the full cooperative on About. Renders an `h2` and `h3`s
 * beneath the page's `h1`.
 */
export function StudioTeam(): React.ReactElement {
  const headingId = useId();

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {STUDIO_TEAM.heading}
      </h2>

      <ul className={styles.members}>
        {STUDIO_TEAM.members.map((member) => (
          <li key={member.id} className={styles.member}>
            <h3 className={styles.memberName}>{member.name}</h3>
            <p className={styles.memberRole}>{member.role}</p>
            {member.email !== undefined && (
              <a href={`mailto:${member.email}`} className={styles.memberEmail}>
                <Mail size={14} aria-hidden="true" />
                {member.email}
              </a>
            )}
          </li>
        ))}
      </ul>

      <Link to={STUDIO_TEAM.aboutLink.to} className={styles.aboutLink}>
        {STUDIO_TEAM.aboutLink.label}
      </Link>
    </section>
  );
}
