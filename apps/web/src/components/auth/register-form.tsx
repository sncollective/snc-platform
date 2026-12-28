import { useState } from "react";
import type React from "react";
import type { FormEvent } from "react";

import { useRouter } from "@tanstack/react-router";
import { z, email as zodEmail, minLength, safeParse } from "zod/mini";

import {
  SIGNUP_AGE_CONFIRMATION_ERROR,
  SIGNUP_AGE_CONFIRMATION_FIELD,
} from "@snc/shared/account-policy-constants";

import { authClient } from "../../lib/auth-client.js";
import { extractFieldErrors } from "../../lib/form-utils.js";
import { getValidReturnTo } from "../../lib/return-to.js";
import formStyles from "../../styles/form.module.css";
import styles from "./auth-form.module.css";
import { AgeEligibilityConfirmation } from "./age-eligibility-confirmation.js";
import { FormField } from "./form-field.js";
import { MastodonLoginDialog } from "./mastodon-login-dialog.js";
import { SocialLoginButtons } from "./social-login-buttons.js";

// ── Private Constants ──

const REGISTER_SCHEMA = z.object({
  name: z.string().check(minLength(1, "Name is required")),
  email: zodEmail("Please enter a valid email address"),
  password: z
    .string()
    .check(minLength(8, "Password must be at least 8 characters")),
  [SIGNUP_AGE_CONFIRMATION_FIELD]: z.literal(true, {
    error: SIGNUP_AGE_CONFIRMATION_ERROR,
  }),
});

type RegisterFields = z.infer<typeof REGISTER_SCHEMA>;

type FieldErrors = Partial<
  Record<"name" | "email" | "password" | typeof SIGNUP_AGE_CONFIRMATION_FIELD, string>
>;

// ── Public Types ──

export interface RegisterFormProps {
  /**
   * Validated relative path the new account is sent to once signed up. An email signup
   * navigates there directly; a social sign-up receives it as its OAuth `callbackURL`.
   */
  readonly returnTo?: string | undefined;
}

// ── Public API ──

/**
 * Email sign-up. On success the route's guard takes over: `router.invalidate()` re-runs it against
 * the fresh session, which sends the new account to `returnTo` and refreshes the shell's
 * server-rendered auth state on the way.
 */
export function RegisterForm({ returnTo }: RegisterFormProps): React.ReactElement {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [showMastodonDialog, setShowMastodonDialog] = useState(false);
  const [password, setPassword] = useState("");
  const [ageEligibilityConfirmed, setAgeEligibilityConfirmed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): RegisterFields | null => {
    const result = safeParse(REGISTER_SCHEMA, {
      name,
      email,
      password,
      [SIGNUP_AGE_CONFIRMATION_FIELD]: ageEligibilityConfirmed,
    });

    if (result.success) {
      setFieldErrors({});
      return result.data;
    }

    setFieldErrors(
      extractFieldErrors(result.error.issues, [
        "name",
        "email",
        "password",
        SIGNUP_AGE_CONFIRMATION_FIELD,
      ]),
    );
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError("");

    const data = validate();
    if (!data) return;

    setIsSubmitting(true);

    try {
      // Better Auth 1.7 preserves this additional body key for the API's before hook, then
      // excludes it from user persistence because it is not a configured user field.
      const signup = {
        name: data.name,
        email: data.email,
        password: data.password,
        [SIGNUP_AGE_CONFIRMATION_FIELD]: data.ageEligibilityConfirmed,
      };
      const result = await authClient.signUp.email(signup);

      if (result.error) {
        setServerError(
          result.error.message ?? "Registration failed. Please try again.",
        );
        return;
      }

      void router.invalidate();
    } catch {
      setServerError("Registration failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {serverError && (
          <div className={formStyles.serverError} role="alert">
            {serverError}
          </div>
        )}

        <FormField
          id="register-name"
          label="Name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          autoComplete="name"
          required
        />

        <FormField
          id="register-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          autoComplete="email"
          required
        />

        <FormField
          id="register-password"
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          autoComplete="new-password"
          required
        />

        <AgeEligibilityConfirmation
          checked={ageEligibilityConfirmed}
          error={fieldErrors.ageEligibilityConfirmed}
          onChange={setAgeEligibilityConfirmed}
        />

        <button
          type="submit"
          className={formStyles.submitButton}
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creating account\u2026" : "Create account"}
        </button>
      </form>
      <SocialLoginButtons
        callbackURL={getValidReturnTo(returnTo)}
        onMastodonClick={() => setShowMastodonDialog(true)}
      />
      <MastodonLoginDialog
        open={showMastodonDialog}
        onClose={() => setShowMastodonDialog(false)}
      />
    </>
  );
}
