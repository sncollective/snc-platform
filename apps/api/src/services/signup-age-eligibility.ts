import { randomUUID } from "node:crypto";

import {
  CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
  SIGNUP_AGE_CONSENT_SOURCE,
  SIGNUP_AGE_CONSENT_TYPE,
  TERMS_OF_SERVICE_VERSION,
} from "@snc/shared";

import { db } from "../db/connection.js";
import { consentLog } from "../db/schema/consent.schema.js";

/**
 * Append the Terms and minimum-age attestation captured by an email/password signup. No birthdate
 * or other age evidence is accepted or stored. The caller must supply the id of an existing user.
 *
 * @throws The database insert error; the auth hook handles it without undoing account creation.
 */
export async function recordSignupAgeEligibility(userId: string): Promise<void> {
  await db.insert(consentLog).values({
    id: randomUUID(),
    userId,
    consentType: SIGNUP_AGE_CONSENT_TYPE,
    policyVersion: TERMS_OF_SERVICE_VERSION,
    consentTextVersion: CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
    source: SIGNUP_AGE_CONSENT_SOURCE,
  });
}
