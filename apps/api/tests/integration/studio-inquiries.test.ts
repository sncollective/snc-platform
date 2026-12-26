import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asc, eq, inArray, sql as drizzleSql } from "drizzle-orm";
import { Hono } from "hono";

import {
  CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";
import type { StudioInquiryStatus } from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { db, sql } from "../../src/db/connection.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../../src/db/schema/mailing-list.schema.js";
import { studioInquiries } from "../../src/db/schema/studio.schema.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { studioRoutes } from "../../src/routes/studio.routes.js";

const mockSendEmail = vi.hoisted(() => vi.fn());
const mockIsEmailConfigured = vi.hoisted(() => vi.fn());
vi.mock("../../src/email/send.js", () => ({
  sendEmail: mockSendEmail,
  isEmailConfigured: mockIsEmailConfigured,
}));

const STAKEHOLDER_ID = randomUUID();
const ADMIN_ID = randomUUID();
const MEMBER_ID = randomUUID();
const USER_IDS = [STAKEHOLDER_ID, ADMIN_ID, MEMBER_ID];
const EMAIL_PATTERN = "studio-integration-%@example.test";

const app = new Hono();
app.onError(errorHandler);
app.route("/api/studio", studioRoutes);

const signInAs = (userId: string | null): void => {
  const now = new Date();
  const session = vi.spyOn(auth.api, "getSession");
  if (userId === null) {
    session.mockResolvedValue(null as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
    return;
  }
  session.mockResolvedValue({
    user: {
      id: userId,
      name: "Studio integration user",
      email: `studio-user-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(), userId, token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000), createdAt: now, updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
};

const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const inquiryValues = (overrides: {
  email?: string;
  status?: StudioInquiryStatus;
  createdAt?: Date;
  preferredContactMethod?: "email" | "phone" | "sms";
  phone?: string | null;
  newsletterOptIn?: boolean;
  newsletterConsentTextVersion?: string | null;
  newsletterPolicyVersion?: string | null;
  services?: Array<"recording" | "mixing">;
} = {}) => ({
  id: randomUUID(),
  name: "Studio integration lead",
  email: overrides.email ?? `studio-integration-${randomUUID()}@example.test`,
  preferredContactMethod: overrides.preferredContactMethod ?? "email",
  phone: overrides.phone ?? null,
  services: overrides.services ?? ["recording"],
  status: overrides.status ?? "new",
  newsletterOptIn: overrides.newsletterOptIn ?? false,
  newsletterConsentTextVersion: overrides.newsletterConsentTextVersion ?? null,
  newsletterPolicyVersion: overrides.newsletterPolicyVersion ?? null,
  createdAt: overrides.createdAt ?? new Date(),
  updatedAt: overrides.createdAt ?? new Date(),
});

const cleanup = async (): Promise<void> => {
  await db.delete(mailingListSubscribers).where(drizzleSql`lower(${mailingListSubscribers.email}) LIKE ${EMAIL_PATTERN}`);
  await db.delete(studioInquiries).where(drizzleSql`lower(${studioInquiries.email}) LIKE ${EMAIL_PATTERN}`);
  await db.delete(users).where(inArray(users.id, USER_IDS));
};

beforeAll(async () => {
  await cleanup();
  const now = new Date();
  await db.insert(users).values(USER_IDS.map((id) => ({
    id,
    name: `Studio integration ${id}`,
    email: `studio-user-${id}@example.test`,
    createdAt: now,
    updatedAt: now,
  })));
  await db.insert(userRoles).values([
    { userId: STAKEHOLDER_ID, role: "stakeholder" },
    { userId: ADMIN_ID, role: "admin" },
  ]);
});

beforeEach(async () => {
  await db.delete(mailingListSubscribers).where(drizzleSql`lower(${mailingListSubscribers.email}) LIKE ${EMAIL_PATTERN}`);
  await db.delete(studioInquiries).where(drizzleSql`lower(${studioInquiries.email}) LIKE ${EMAIL_PATTERN}`);
  mockSendEmail.mockReset();
  mockSendEmail.mockResolvedValue(undefined);
  mockIsEmailConfigured.mockReset();
  mockIsEmailConfigured.mockReturnValue(false);
  signInAs(null);
});

afterAll(cleanup);

describe("studio inquiry persistence constraints", () => {
  it("persists a public submission with initial status and server-stamped consent", async () => {
    const email = `studio-integration-${randomUUID()}@example.test`;
    const res = await app.request("/api/studio/inquiries", jsonRequest("POST", {
      name: "Jane Smith",
      email,
      services: ["recording", "mixing", "recording"],
      newsletterOptIn: true,
      newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
    }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true });
    const [stored] = await db.select().from(studioInquiries).where(eq(studioInquiries.email, email));
    expect(stored).toMatchObject({
      status: "new",
      services: ["recording", "mixing"],
      newsletterOptIn: true,
      newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
      newsletterPolicyVersion: PRIVACY_POLICY_VERSION,
      notifiedAt: null,
    });
    const [subscriber] = await db.select().from(mailingListSubscribers).where(eq(mailingListSubscribers.email, email));
    if (!subscriber) throw new Error("Expected a pending mailing-list subscriber");
    expect(subscriber).toMatchObject({ status: "pending", name: "Jane Smith" });
    const events = await db.select().from(mailingListConsentEvents).where(eq(mailingListConsentEvents.subscriberId, subscriber.id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: "requested",
      source: "web_subscribe",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
    });
  });

  it("does not expose or resend double opt-in to an existing active subscriber", async () => {
    const email = `studio-integration-${randomUUID()}@example.test`;
    const subscriberId = randomUUID();
    const now = new Date();
    await db.insert(mailingListSubscribers).values({
      id: subscriberId,
      email: email.toUpperCase(),
      name: "Existing Listener",
      status: "active",
      confirmedAt: now,
      lastConfirmationSentAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(mailingListConsentEvents).values([
      {
        id: randomUUID(),
        subscriberId,
        eventType: "requested",
        source: "web_subscribe",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
        createdAt: new Date(now.getTime() - 2_000),
      },
      {
        id: randomUUID(),
        subscriberId,
        eventType: "confirmed",
        source: "email_confirm",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
        createdAt: new Date(now.getTime() - 1_000),
      },
    ]);
    const stateOfSubscriber = async () => {
      const [subscriberRows, events] = await Promise.all([
        db.select().from(mailingListSubscribers).where(eq(mailingListSubscribers.id, subscriberId)),
        db.select().from(mailingListConsentEvents)
          .where(eq(mailingListConsentEvents.subscriberId, subscriberId))
          .orderBy(asc(mailingListConsentEvents.createdAt), asc(mailingListConsentEvents.id)),
      ]);
      return { subscriber: subscriberRows[0], events };
    };
    const before = await stateOfSubscriber();
    mockIsEmailConfigured.mockReturnValue(true);

    const res = await app.request("/api/studio/inquiries", jsonRequest("POST", {
      name: "A Different Submitter",
      email,
      services: ["recording"],
      newsletterOptIn: true,
      newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
    }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true });
    expect(await stateOfSubscriber()).toEqual(before);
    // The two ordinary Studio emails may be sent, but no mailing-list confirmation is.
    expect(mockSendEmail).toHaveBeenCalledTimes(2);
    const subjects = mockSendEmail.mock.calls.map(([options]) => (options as { subject: string }).subject);
    expect(subjects).not.toContain("Confirm your subscription to S/NC updates");
  });

  it.each([
    ["studio_inquiries_contact_phone_check", inquiryValues({ preferredContactMethod: "phone", phone: null })],
    ["studio_inquiries_newsletter_consent_check", inquiryValues({ newsletterOptIn: true })],
    ["studio_inquiries_services_nonempty_check", inquiryValues({ services: [] })],
  ])("enforces %s", async (constraint, values) => {
    await expect(db.insert(studioInquiries).values(values)).rejects.toMatchObject({
      cause: { code: "23514", constraint_name: constraint },
    });
  });

  it("enforces the status CHECK", async () => {
    const values = inquiryValues();
    await expect(db.insert(studioInquiries).values({ ...values, status: "invalid" as StudioInquiryStatus })).rejects.toMatchObject({
      cause: { code: "23514", constraint_name: "studio_inquiries_status_check" },
    });
  });

  it("creates the functional lower-email index backing the confirmation cap", async () => {
    const rows = await sql<Array<{ indexdef: string }>>`
      SELECT indexdef FROM pg_indexes WHERE indexname = 'studio_inquiries_lower_email_created_idx'
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.indexdef).toContain("lower(email)");
  });
});

describe("admin inquiry deletion", () => {
  it("lets only an admin erase an inquiry", async () => {
    const [seeded] = await db.insert(studioInquiries).values(inquiryValues()).returning();
    if (!seeded) throw new Error("Failed to seed inquiry");

    signInAs(STAKEHOLDER_ID);
    expect((await app.request(`/api/studio/inquiries/${seeded.id}`, { method: "DELETE" })).status).toBe(403);
    signInAs(MEMBER_ID);
    expect((await app.request(`/api/studio/inquiries/${seeded.id}`, { method: "DELETE" })).status).toBe(403);
    signInAs(null);
    expect((await app.request(`/api/studio/inquiries/${seeded.id}`, { method: "DELETE" })).status).toBe(401);

    signInAs(ADMIN_ID);
    const deleted = await app.request(`/api/studio/inquiries/${seeded.id}`, { method: "DELETE" });
    expect(deleted.status).toBe(204);
    expect(await db.select({ id: studioInquiries.id }).from(studioInquiries).where(eq(studioInquiries.id, seeded.id))).toEqual([]);
  });

  it("returns 404 to an admin for an unknown id", async () => {
    signInAs(ADMIN_ID);
    const res = await app.request(`/api/studio/inquiries/${randomUUID()}`, { method: "DELETE" });
    expect(res.status).toBe(404);
  });
});

describe("stakeholder inquiry API", () => {
  it("filters by status and follows newest-first keyset cursors", async () => {
    // Use future-pinned timestamps so seeded rows always sort ahead of any
    // pre-existing inquiries in a shared dev database.
    await db.insert(studioInquiries).values([
      inquiryValues({ createdAt: new Date("2099-01-01T00:00:00.000Z") }),
      inquiryValues({ createdAt: new Date("2099-01-03T00:00:00.000Z") }),
      inquiryValues({ status: "archived", createdAt: new Date("2099-01-02T00:00:00.000Z") }),
    ]);
    signInAs(STAKEHOLDER_ID);
    const first = await app.request("/api/studio/inquiries?status=new&limit=1");
    expect(first.status).toBe(200);
    const firstBody = await first.json() as { items: Array<{ id: string; createdAt: string }>; nextCursor: string };
    expect(firstBody.items).toHaveLength(1);
    expect(firstBody.items[0]?.createdAt).toBe("2099-01-03T00:00:00.000Z");
    expect(firstBody.nextCursor).toEqual(expect.any(String));

    const second = await app.request(`/api/studio/inquiries?status=new&limit=1&cursor=${encodeURIComponent(firstBody.nextCursor)}`);
    const secondBody = await second.json() as { items: Array<{ createdAt: string }>; nextCursor: string | null };
    expect(secondBody.items[0]?.createdAt).toBe("2099-01-01T00:00:00.000Z");
  });

  it("reads and persists triage status, notes, and actor", async () => {
    const [seeded] = await db.insert(studioInquiries).values(inquiryValues()).returning();
    if (!seeded) throw new Error("Failed to seed inquiry");
    signInAs(STAKEHOLDER_ID);
    const get = await app.request(`/api/studio/inquiries/${seeded.id}`);
    expect(get.status).toBe(200);
    const patch = await app.request(`/api/studio/inquiries/${seeded.id}`, jsonRequest("PATCH", {
      status: "contacted",
      internalNotes: "Called and left a message",
    }));
    expect(patch.status).toBe(200);
    const body = await patch.json() as { inquiry: { status: string; internalNotes: string; updatedBy: string } };
    expect(body.inquiry).toMatchObject({
      status: "contacted",
      internalNotes: "Called and left a message",
      updatedBy: STAKEHOLDER_ID,
    });
  });

  it.each(["GET", "PATCH"] as const)("returns 404 for an unknown inquiry on %s", async (method) => {
    signInAs(ADMIN_ID);
    const res = await app.request(
      `/api/studio/inquiries/${randomUUID()}`,
      method === "PATCH" ? jsonRequest(method, { status: "archived" }) : { method },
    );
    expect(res.status).toBe(404);
  });

  it.each([
    ["GET", "/api/studio/inquiries"],
    ["GET", `/api/studio/inquiries/${randomUUID()}`],
    ["PATCH", `/api/studio/inquiries/${randomUUID()}`],
  ])("enforces 401/403 and both privileged roles on %s %s", async (method, path) => {
    const init = method === "PATCH" ? jsonRequest(method, { status: "new" }) : { method };
    signInAs(null);
    expect((await app.request(path, init)).status).toBe(401);
    signInAs(MEMBER_ID);
    expect((await app.request(path, init)).status).toBe(403);
    signInAs(STAKEHOLDER_ID);
    expect((await app.request(path, init)).status).not.toBe(403);
    signInAs(ADMIN_ID);
    expect((await app.request(path, init)).status).not.toBe(403);
  });

  it("counts mixed-case recipients in the rolling 24-hour confirmation cap", async () => {
    mockIsEmailConfigured.mockReturnValue(true);
    const base = randomUUID();
    for (const localPart of [`Studio-Integration-${base}`, `studio-integration-${base}`, `STUDIO-INTEGRATION-${base}`]) {
      const res = await app.request("/api/studio/inquiries", jsonRequest("POST", {
        name: "Repeat lead",
        email: `${localPart}@example.test`,
        services: ["recording"],
      }));
      expect(res.status).toBe(201);
    }
    expect(mockSendEmail).toHaveBeenCalledTimes(5);
    const recipients = mockSendEmail.mock.calls.map(([options]) => (options as { to: string }).to);
    expect(recipients.filter((recipient) => recipient.toLowerCase().includes(`studio-integration-${base}`))).toHaveLength(2);
  });
});
