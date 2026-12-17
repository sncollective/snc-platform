import { describe, expect, it } from "vitest";

import {
  CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
  CreateStudioInquirySchema,
  ListStudioInquiriesQuerySchema,
  STUDIO_INQUIRY_SERVICES,
  UpdateStudioInquirySchema,
  parseMusicLinks,
} from "../src/index.js";

const validInquiry = {
  name: "  Jane Smith  ",
  email: "  jane@example.com  ",
  services: ["recording"],
};

describe("CreateStudioInquirySchema", () => {
  it("trims required contact fields and defaults contact and newsletter choices", () => {
    const result = CreateStudioInquirySchema.parse(validInquiry);
    expect(result.name).toBe("Jane Smith");
    expect(result.email).toBe("jane@example.com");
    expect(result.preferredContactMethod).toBe("email");
    expect(result.newsletterOptIn).toBe(false);
  });

  it("accepts the real intake service vocabulary and deduplicates selections", () => {
    const result = CreateStudioInquirySchema.parse({
      ...validInquiry,
      services: [...STUDIO_INQUIRY_SERVICES, "recording"],
    });
    expect(result.services).toEqual([...STUDIO_INQUIRY_SERVICES]);
  });

  it("rejects an empty service selection and legacy marketing-only services", () => {
    expect(() => CreateStudioInquirySchema.parse({ ...validInquiry, services: [] })).toThrow();
    expect(() => CreateStudioInquirySchema.parse({ ...validInquiry, services: ["practice-space"] })).toThrow();
  });

  it.each(["phone", "sms"] as const)("requires a usable phone number for %s contact", (method) => {
    expect(() => CreateStudioInquirySchema.parse({
      ...validInquiry,
      preferredContactMethod: method,
      phone: "123456",
    })).toThrow();
    expect(CreateStudioInquirySchema.parse({
      ...validInquiry,
      preferredContactMethod: method,
      phone: " 123-4567 ",
    }).phone).toBe(" 123-4567 ");
  });

  it("allows phone contact details to be omitted for email contact", () => {
    expect(CreateStudioInquirySchema.parse({
      ...validInquiry,
      preferredContactMethod: "email",
    }).phone).toBeUndefined();
  });

  it("requires the active consent text version only when newsletter opt-in is checked", () => {
    expect(CreateStudioInquirySchema.parse({
      ...validInquiry,
      newsletterOptIn: true,
      newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
    }).newsletterOptIn).toBe(true);
    expect(() => CreateStudioInquirySchema.parse({ ...validInquiry, newsletterOptIn: true })).toThrow();
    expect(() => CreateStudioInquirySchema.parse({
      ...validInquiry,
      newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
    })).toThrow();
  });

  it("accepts an optional non-semantic honeypot field", () => {
    expect(CreateStudioInquirySchema.parse({ ...validInquiry, contactRef: "bot" }).contactRef).toBe("bot");
  });
});

describe("parseMusicLinks", () => {
  it("marks only absolute HTTP(S) URLs as links", () => {
    const segments = parseMusicLinks("https://example.com/a\nhttp://example.org/b javascript:alert(1) data:text/html,bad");
    expect(segments.filter((segment) => segment.type === "url").map((segment) => segment.href)).toEqual([
      "https://example.com/a",
      "http://example.org/b",
    ]);
    expect(segments.some((segment) => segment.type === "url" && segment.value.startsWith("javascript:"))).toBe(false);
    expect(segments.some((segment) => segment.type === "url" && segment.value.startsWith("data:"))).toBe(false);
  });

  it("retains unsafe schemes and whitespace as plain text", () => {
    const segments = parseMusicLinks("vbscript:bad\nhttps://example.com");
    expect(segments[0]).toEqual({ type: "text", value: "vbscript:bad" });
    expect(segments[1]).toEqual({ type: "text", value: "\n" });
  });
});

describe("stakeholder triage schemas", () => {
  it("defaults list size and accepts a status filter", () => {
    expect(ListStudioInquiriesQuerySchema.parse({})).toEqual({ limit: 25 });
    expect(ListStudioInquiriesQuerySchema.parse({ status: "new", limit: "100" })).toEqual({ status: "new", limit: 100 });
  });

  it("requires at least one patch field", () => {
    expect(() => UpdateStudioInquirySchema.parse({})).toThrow();
    expect(UpdateStudioInquirySchema.parse({ internalNotes: "Called" }).internalNotes).toBe("Called");
    expect(UpdateStudioInquirySchema.parse({ status: "contacted" }).status).toBe("contacted");
  });
});
