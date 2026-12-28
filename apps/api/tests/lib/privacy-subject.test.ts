import { describe, expect, it } from "vitest";

import { deriveSubjectHash } from "../../src/lib/privacy-subject.js";
import { TEST_CONFIG } from "../helpers/test-constants.js";

describe("deriveSubjectHash", () => {
  it("normalizes case and surrounding whitespace and reports hash version 1", () => {
    const lower = deriveSubjectHash("person@example.test", TEST_CONFIG);
    const upper = deriveSubjectHash("  PERSON@EXAMPLE.TEST  ", TEST_CONFIG);

    expect(lower).toEqual(upper);
    expect(lower.hashVersion).toBe(1);
    expect(lower.subjectHash).toMatch(/^[a-f0-9]{64}$/);
    expect(lower.subjectHash).not.toContain("person@example.test");
  });

  it("uses an independent configured HMAC key instead of the Better Auth HKDF fallback", () => {
    const dedicated = deriveSubjectHash("person@example.test", {
      ...TEST_CONFIG,
      PRIVACY_LOG_HMAC_KEY: "test-secret-".padEnd(32, "0"),
    });
    const fallback = deriveSubjectHash("person@example.test", TEST_CONFIG);

    expect(dedicated.subjectHash).not.toBe(fallback.subjectHash);
    expect(deriveSubjectHash("person@example.test", {
      ...TEST_CONFIG,
      BETTER_AUTH_SECRET: "test-secret-".padEnd(32, "1"),
      PRIVACY_LOG_HMAC_KEY: "test-secret-".padEnd(32, "0"),
    }).subjectHash).toBe(dedicated.subjectHash);
  });
});
