import { useState } from "react";
import type React from "react";

import { authClient } from "../../lib/auth-client.js";
import formStyles from "../../styles/form.module.css";
import { Button } from "../ui/button.js";
import styles from "./session-security-settings.module.css";

/** Revoke every session except the current one, with pending and outcome feedback. */
export function SessionSecuritySettings(): React.ReactElement {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleSignOutOtherDevices = async (): Promise<void> => {
    setErrorMessage("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      const result = await authClient.revokeOtherSessions({});
      if (result.error) {
        setErrorMessage("Could not sign out of other devices. Please try again.");
        return;
      }
      setSuccessMessage("All other devices have been signed out.");
    } catch {
      setErrorMessage("Could not sign out of other devices. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby="session-security-heading">
      <div>
        <h2 id="session-security-heading">Session security</h2>
        <p>Sign out every other browser and device while keeping this one signed in.</p>
      </div>
      <div className={styles.actions}>
        <Button
          variant="danger"
          disabled={isSubmitting}
          aria-busy={isSubmitting ? "true" : undefined}
          onClick={() => void handleSignOutOtherDevices()}
        >
          {isSubmitting ? "Signing out other devices…" : "Sign out of all other devices"}
        </Button>
      </div>
      {errorMessage && (
        <p className={formStyles.serverError} role="alert">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p className={formStyles.successMessage} role="status">
          {successMessage}
        </p>
      )}
    </section>
  );
}
