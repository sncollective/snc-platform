import type React from "react";

import type { FounderPreference, FounderPreferenceOption } from "@snc/shared";
import { FOUNDER_PREFERENCE_OTHER_MAX_LENGTH } from "@snc/shared";

import { clsx } from "clsx/lite";

import { isFounderPreferenceKey } from "../../lib/founder-preference.js";
import formStyles from "../../styles/form.module.css";
import styles from "./founder-preference-picker.module.css";

// ── Public Types ──

export interface FounderPreferencePickerProps {
  /** Unique prefix for the input ids; two pickers never share a page, but the prefix keeps them distinct anyway. */
  readonly id: string;
  /** The question the group answers; the fieldset legend names the radio group. */
  readonly legend: string;
  /** Options from the live Founder config, in the operator's order. */
  readonly options: readonly FounderPreferenceOption[];
  /** The current choice in write shape, or `null` when nothing is selected. */
  readonly value: FounderPreference | null;
  readonly onChange: (next: FounderPreference | null) => void;
  /** Helper text under the legend, e.g. that the choice can be changed later. */
  readonly hint?: string | undefined;
  /** Validation message for the free-text "Other" input. */
  readonly otherError?: string | undefined;
  readonly disabled?: boolean;
}

// ── Public API ──

/**
 * The content/services preference a Founder picks at checkout and edits in Settings: one
 * native radio per config option plus a free-text input revealed by the `other` option.
 * Selecting an option emits the write shape, which clears the text unless the option is
 * `other`. Nothing is required: `value` may stay `null`.
 */
export function FounderPreferencePicker({
  id,
  legend,
  options,
  value,
  onChange,
  hint,
  otherError,
  disabled,
}: FounderPreferencePickerProps): React.ReactElement {
  const selectedKey = value?.option ?? "";
  const isOther = selectedKey === "other";
  const hintId = `${id}-hint`;
  const otherInputId = `${id}-other`;
  const otherErrorId = `${id}-other-error`;

  const select = (option: FounderPreferenceOption): void => {
    if (!isFounderPreferenceKey(option.key)) return;
    onChange({
      option: option.key,
      otherText: option.key === "other" ? (value?.option === "other" ? (value.otherText ?? "") : "") : null,
    });
  };

  return (
    <fieldset className={styles.fieldset} disabled={disabled}>
      <legend className={formStyles.label}>{legend}</legend>
      {hint !== undefined && (
        <p className={clsx(formStyles.fieldHint, styles.hint)} id={hintId}>
          {hint}
        </p>
      )}
      <div className={styles.options}>
        {options.map((option) => {
          const isSelected = selectedKey === option.key;
          return (
            <label key={option.key} className={styles.option} data-selected={isSelected}>
              <input
                type="radio"
                name={`${id}-option`}
                value={option.key}
                checked={isSelected}
                onChange={() => select(option)}
                aria-describedby={hint !== undefined ? hintId : undefined}
              />
              <span>
                <strong>{option.label}</strong>
                {option.description !== "" && <small>{option.description}</small>}
              </span>
            </label>
          );
        })}
      </div>
      {isOther && (
        <div className={formStyles.fieldGroup}>
          <label htmlFor={otherInputId} className={formStyles.label}>
            Tell us what you would like to see
          </label>
          <input
            id={otherInputId}
            type="text"
            className={clsx(formStyles.input, otherError !== undefined && formStyles.inputError)}
            value={value?.otherText ?? ""}
            maxLength={FOUNDER_PREFERENCE_OTHER_MAX_LENGTH}
            onChange={(e) => onChange({ option: "other", otherText: e.target.value })}
            aria-invalid={otherError !== undefined ? true : undefined}
            aria-describedby={otherError !== undefined ? otherErrorId : undefined}
          />
          {otherError !== undefined && (
            <span id={otherErrorId} className={formStyles.fieldError} role="alert">
              {otherError}
            </span>
          )}
        </div>
      )}
    </fieldset>
  );
}
