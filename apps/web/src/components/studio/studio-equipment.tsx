import { ChevronRight } from "lucide-react";
import type React from "react";
import { useId } from "react";

import {
  CollapsibleContent,
  CollapsibleIndicator,
  CollapsibleRoot,
  CollapsibleTrigger,
} from "../ui/collapsible.js";
import { STUDIO_GEAR_LIST } from "./studio-page-content.js";
import styles from "./studio-equipment.module.css";

// ── Private Constants ──

/** Groups expanded on first paint; the rest stay collapsed so the list stays scannable. */
const DEFAULT_OPEN_GROUPS = 2;

// ── Public API ──

/**
 * Categorized, expandable gear inventory. Each category is an Ark UI Collapsible whose
 * trigger sits inside an `h3` (the same pattern as the About page bios), so the heading
 * doubles as the expand control. Renders an `h2` and `h3`s beneath the page's `h1`.
 */
export function StudioEquipment(): React.ReactElement {
  const headingId = useId();

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 id={headingId} className={styles.heading}>
          {STUDIO_GEAR_LIST.heading}
        </h2>
        <p className={styles.intro}>{STUDIO_GEAR_LIST.intro}</p>
      </div>

      <ul className={styles.groups}>
        {STUDIO_GEAR_LIST.groups.map((group, index) => {
          const itemCount = group.items.length;
          return (
            <li key={group.id} className={styles.group}>
              <CollapsibleRoot defaultOpen={index < DEFAULT_OPEN_GROUPS}>
                <h3 className={styles.groupHeading}>
                  <CollapsibleTrigger className={styles.trigger}>
                    <CollapsibleIndicator>
                      <ChevronRight size={16} aria-hidden="true" />
                    </CollapsibleIndicator>
                    <span className={styles.groupName}>{group.name}</span>
                    <span className={styles.count}>
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </span>
                  </CollapsibleTrigger>
                </h3>
                <CollapsibleContent>
                  <ul className={styles.items}>
                    {group.items.map((item) => (
                      <li key={item} className={styles.item}>
                        {item}
                      </li>
                    ))}
                  </ul>
                </CollapsibleContent>
              </CollapsibleRoot>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
