import { useState } from "react";
import type React from "react";

import { Link } from "@tanstack/react-router";

import type {
  FounderContribution,
  FounderContributionStatus,
  FounderMeResponse,
  FounderPreference,
  FounderPreferenceRead,
  UpdateFounderPreferenceRequest,
} from "@snc/shared";
import { FOUNDER_PREFERENCE_OPTIONS } from "@snc/shared";

import { clsx } from "clsx/lite";

import { formatDate, formatPrice } from "../../lib/format.js";
import {
  toFounderPreferenceWrite,
  validateFounderPreference,
} from "../../lib/founder-preference.js";
import buttonStyles from "../../styles/button.module.css";
import errorStyles from "../../styles/error-alert.module.css";
import successStyles from "../../styles/success-alert.module.css";
import { FounderBadge } from "./founder-badge.js";
import { FounderPreferencePicker } from "./founder-preference-picker.js";
import styles from "./founder-supporter-card.module.css";

// ── Private Constants ──

const CADENCE_LABELS: Record<FounderContribution["cadence"], string> = {
  monthly: "Monthly",
  one_time: "One-time",
};

const STATUS_LABELS: Record<FounderContributionStatus, string> = {
  completed: "Completed",
  active: "Active",
  past_due: "Past due",
  canceled: "Canceled",
};

const STATUS_CLASS: Record<FounderContributionStatus, string | undefined> = {
  completed: styles.statusCompleted,
  active: styles.statusActive,
  past_due: styles.statusPastDue,
  canceled: styles.statusCanceled,
};

const PREFERENCE_LEGEND = "What would you most like to see us focus on?";
const PREFERENCE_HINT = "You can change this at any time.";
const UNLISTED_NOTE =
  "Your earlier preference is an option we no longer offer. Pick a new one whenever you like; your earlier answer stays on record until you save.";

// ── Public Types ──

export interface FounderSupporterCardProps {
  /** The signed-in Founder's status, preference and contribution history. */
  readonly me: FounderMeResponse;
  /** Persist a new preference; resolves with what the server stored, rejects with the API error. */
  readonly onSave: (preference: UpdateFounderPreferenceRequest) => Promise<FounderPreferenceRead>;
}

// ── Private Components ──

interface FounderPreferenceEditorProps {
  /** The stored preference in read shape; `null` when none is stored. */
  readonly stored: FounderPreferenceRead | null;
  readonly onSave: (preference: UpdateFounderPreferenceRequest) => Promise<FounderPreferenceRead>;
}

/**
 * The editable preference. It starts from the stored choice and, after a successful save,
 * adopts exactly what the server stored (the server trims and normalises). An unlisted stored
 * key leaves no radio selected and explains why.
 */
function FounderPreferenceEditor({ stored, onSave }: FounderPreferenceEditorProps): React.ReactElement {
  const [value, setValue] = useState<FounderPreference | null>(() => toFounderPreferenceWrite(stored));
  const [otherError, setOtherError] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const isUnlisted = stored !== null && !stored.isListed;

  const handleSave = async (): Promise<void> => {
    if (value === null) return;
    const result = validateFounderPreference(value);
    if (!result.ok) {
      setOtherError(result.message);
      return;
    }
    setOtherError(undefined);
    setError(null);
    setSaved(false);
    setIsSaving(true);
    try {
      setValue(toFounderPreferenceWrite(await onSave(value)));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your preference could not be saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.editor}>
      {isUnlisted && (
        <p className={styles.unlistedNote} role="status">
          {UNLISTED_NOTE}
        </p>
      )}
      <FounderPreferencePicker
        id="founder-settings-preference"
        legend={PREFERENCE_LEGEND}
        hint={PREFERENCE_HINT}
        options={FOUNDER_PREFERENCE_OPTIONS}
        value={value}
        onChange={(next) => {
          setValue(next);
          setOtherError(undefined);
          setSaved(false);
        }}
        otherError={otherError}
        disabled={isSaving}
      />
      {error !== null && (
        <div className={errorStyles.error} role="alert">
          {error}
        </div>
      )}
      {saved && (
        <p className={successStyles.success} role="status">
          Preference saved.
        </p>
      )}
      <div>
        <button
          type="button"
          className={buttonStyles.primaryButton}
          disabled={isSaving || value === null}
          onClick={() => { void handleSave(); }}
        >
          {isSaving ? "Saving…" : "Save preference"}
        </button>
      </div>
    </div>
  );
}

// ── Public API ──

/**
 * The Founder Supporter card on `/settings/subscriptions`: badge and join date, the editable
 * content/services preference, and the contribution history. Expects the page's `h1`; its own
 * heading is an `h2` and the history heading an `h3`.
 */
export function FounderSupporterCard({ me, onSave }: FounderSupporterCardProps): React.ReactElement {
  return (
    <section className={styles.card} aria-labelledby="founder-supporter-heading">
      <div className={styles.header}>
        <h2 id="founder-supporter-heading" className={styles.heading}>
          Founder Supporter
        </h2>
        <FounderBadge />
      </div>
      {me.founderSince !== null && (
        <p className={styles.since}>Founder since {formatDate(me.founderSince)}</p>
      )}

      <FounderPreferenceEditor stored={me.preference} onSave={onSave} />

      <div className={styles.history}>
        <h3 className={styles.subHeading}>Your contributions</h3>
        {me.contributions.length === 0 ? (
          <p className={styles.empty}>No contributions recorded yet.</p>
        ) : (
          <ul className={styles.contributions}>
            {me.contributions.map((contribution) => (
              <li key={contribution.id} className={styles.contribution}>
                <span className={styles.contributionAmount}>
                  {formatPrice(contribution.amountCents)}
                  <span className={styles.contributionCadence}>
                    {" "}
                    {CADENCE_LABELS[contribution.cadence]}
                  </span>
                </span>
                <span className={clsx(styles.statusBadge, STATUS_CLASS[contribution.status])}>
                  {STATUS_LABELS[contribution.status]}
                </span>
                <span className={styles.contributionDate}>{formatDate(contribution.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** The compact line on the settings index: badge, join date and a link to edit the preference. */
export function FounderSummary({ founderSince }: { readonly founderSince: string | null }): React.ReactElement {
  return (
    <div className={styles.summary}>
      <FounderBadge />
      <span className={styles.summaryText}>
        {founderSince !== null ? `Founder since ${formatDate(founderSince)}` : "Founder Supporter"}
      </span>
      <Link to="/settings/subscriptions" className={styles.summaryLink}>
        View or change your preference
      </Link>
    </div>
  );
}
