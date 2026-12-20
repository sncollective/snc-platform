import { useState } from "react";
import type React from "react";
import type { FormEvent } from "react";

import { clsx } from "clsx/lite";
import { z, maxLength, minLength, safeParse } from "zod/mini";

import { authClient } from "../../lib/auth-client.js";
import formStyles from "../../styles/form.module.css";
import { FormField } from "../auth/form-field.js";
import styles from "./profile-settings-form.module.css";

// ── Private Constants ──

const PROFILE_SCHEMA = z.object({
  name: z
    .string()
    .check(
      minLength(1, "Display name is required"),
      maxLength(100, "Display name must be 100 characters or fewer"),
    ),
});

// ── Public Types ──

export interface ProfileSettingsFormProps {
  /** Signed-in user's email address (read-only). */
  readonly email: string;
  /** Signed-in user's current display name. */
  readonly initialName: string;
  /** Whether the session is still resolving. */
  readonly isPending?: boolean;
}

// ── Public API ──

/** Profile section for viewing account email and updating display name. */
export function ProfileSettingsForm({
  email,
  initialName,
  isPending = false,
}: ProfileSettingsFormProps): React.ReactElement {
  const [draftName, setDraftName] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const displayName = draftName ?? initialName;

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setServerError("");
    setSuccessMessage("");

    const parsed = safeParse(PROFILE_SCHEMA, { name: displayName.trim() });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Display name is required");
      return;
    }

    setFieldError(undefined);
    setIsSubmitting(true);

    try {
      const result = await authClient.updateUser({ name: parsed.data.name });

      if (result?.error) {
        setServerError(
          result.error.message ?? "Failed to update profile. Please try again.",
        );
        return;
      }

      setDraftName(parsed.data.name);
      setSuccessMessage("Profile updated.");
    } catch (err) {
      setServerError(
        err instanceof Error && err.message
          ? err.message
          : "Failed to update profile. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby="profile-heading">
      <h2 id="profile-heading">Profile</h2>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {serverError && (
          <div className={formStyles.serverError} role="alert">
            {serverError}
          </div>
        )}

        {successMessage && (
          <div className={formStyles.successMessage} role="status">
            {successMessage}
          </div>
        )}

        <div className={formStyles.fieldGroup}>
          <label htmlFor="profile-email" className={formStyles.label}>
            Email
          </label>
          <input
            id="profile-email"
            type="email"
            value={email}
            readOnly
            className={clsx(formStyles.input, styles.readOnlyInput)}
          />
        </div>

        <FormField
          id="profile-display-name"
          label="Display name"
          type="text"
          value={displayName}
          onChange={(e) => {
            setDraftName(e.target.value);
            if (fieldError) setFieldError(undefined);
            if (successMessage) setSuccessMessage("");
          }}
          error={fieldError}
          autoComplete="name"
          maxLength={100}
          required
        />

        <button
          type="submit"
          className={formStyles.submitButton}
          disabled={isSubmitting || isPending}
        >
          {isSubmitting ? "Saving\u2026" : "Save changes"}
        </button>
      </form>
    </section>
  );
}
