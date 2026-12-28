import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
  SIGNUP_AGE_CONFIRMATION_ERROR,
  SIGNUP_AGE_CONSENT_SOURCE,
  SIGNUP_AGE_CONSENT_TYPE,
  TERMS_OF_SERVICE_VERSION,
} from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { consentLog } from "../../src/db/schema/consent.schema.js";
import { users } from "../../src/db/schema/user.schema.js";

const RUN_ID = randomUUID();
const REFUSED_EMAIL = `signup-refused-${RUN_ID}@example.test`;
const ACCEPTED_EMAIL = `signup-accepted-${RUN_ID}@example.test`;

const signup = (email: string, confirmed?: boolean): Promise<Response> =>
  auth.handler(new Request(`${config.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Signup eligibility integration",
      email,
      password: "integration-password-123",
      ...(confirmed !== undefined && { ageEligibilityConfirmed: confirmed }),
    }),
  }));

afterAll(async () => {
  await db.delete(users).where(inArray(users.email, [REFUSED_EMAIL, ACCEPTED_EMAIL]));
});

describe("email signup age eligibility integration", () => {
  it("refuses an unconfirmed signup before creating a user or consent row", async () => {
    const response = await signup(REFUSED_EMAIL);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "AGE_ELIGIBILITY_CONFIRMATION_REQUIRED",
      message: SIGNUP_AGE_CONFIRMATION_ERROR,
    });
    expect(await db.select({ id: users.id }).from(users).where(eq(users.email, REFUSED_EMAIL))).toEqual([]);
  });

  it("creates a confirmed account and persists its exact consent attestation", async () => {
    const response = await signup(ACCEPTED_EMAIL, true);

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.user.email).toBe(ACCEPTED_EMAIL);
    expect(body.user).not.toHaveProperty("ageEligibilityConfirmed");

    const rows = await db.select().from(consentLog).where(eq(consentLog.userId, body.user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      consentType: SIGNUP_AGE_CONSENT_TYPE,
      policyVersion: TERMS_OF_SERVICE_VERSION,
      consentTextVersion: CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
      source: SIGNUP_AGE_CONSENT_SOURCE,
    });
  });
});
