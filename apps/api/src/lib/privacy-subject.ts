import { createHmac, hkdfSync } from "node:crypto";

import { PRIVACY_SUBJECT_HASH_VERSION } from "@snc/shared";

import type { Config } from "../config.js";

const HASH_INFO = "snc-privacy-request-subject-hash-v1";
const HASH_SALT = "snc-privacy-request-subject-hash-salt-v1";

export interface PrivacySubjectHash {
  readonly subjectHash: string;
  readonly hashVersion: number;
}

/** Derive the version-1 keyed hash from a trimmed, case-normalized email without retaining the email. */
export const deriveSubjectHash = (
  email: string,
  config: Pick<Config, "BETTER_AUTH_SECRET" | "PRIVACY_LOG_HMAC_KEY">,
): PrivacySubjectHash => {
  const key = config.PRIVACY_LOG_HMAC_KEY ?? Buffer.from(
    hkdfSync("sha256", config.BETTER_AUTH_SECRET, HASH_SALT, HASH_INFO, 32),
  );
  return {
    subjectHash: createHmac("sha256", key).update(email.trim().toLowerCase()).digest("hex"),
    hashVersion: PRIVACY_SUBJECT_HASH_VERSION,
  };
};
