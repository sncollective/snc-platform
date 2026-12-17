import { describe, expect, it } from "vitest";

import type { StudioInquiryRecord } from "@snc/shared";

import {
  formatStudioInquiryConfirmationEmail,
  formatStudioInquiryNotificationEmail,
} from "../../../src/email/templates.js";

const inquiry: StudioInquiryRecord = {
  id: "4b33c184-5965-4e3e-b06c-f7db0ebca848",
  name: "<img src=x onerror=alert(1)>",
  bandOrProjectName: "Band & Friends",
  email: "jane@example.com",
  phone: null,
  preferredContactMethod: "email",
  musicLinks: "https://example.com/<private>",
  background: "A \"quoted\" background",
  services: ["recording", "audio-podcast-production"],
  projectType: "ep",
  projectDetails: "Details <script>alert(1)</script>",
  availability: null,
  budgetRange: "500-1500",
  demoInterest: "yes",
  referralSource: "word-of-mouth",
  newsletterOptIn: true,
  newsletterConsentTextVersion: "studio-newsletter-v1",
  newsletterPolicyVersion: "2026-06-15",
  status: "new",
  internalNotes: "",
  notifiedAt: null,
  updatedBy: null,
  createdAt: "2026-12-17T00:00:00.000Z",
  updatedAt: "2026-12-17T00:00:00.000Z",
};

describe("studio inquiry email templates", () => {
  it("HTML-escapes every submitted value in the internal notification", () => {
    const email = formatStudioInquiryNotificationEmail(
      inquiry,
      "https://snc.coop/studio/inquiries?selected=4b33c184-5965-4e3e-b06c-f7db0ebca848",
    );
    expect(email.text).toContain("Band & Friends");
    expect(email.text).toContain("Audio & podcast production");
    expect(email.text).toContain("studio-newsletter-v1");
    expect(email.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(email.html).toContain("Details &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(email.html).not.toContain("<script>alert(1)</script>");
    expect(email.html).not.toContain("<img src=x");
    expect(email.html).toContain("Open in the stakeholder inbox");
  });

  it("uses fixed confirmation copy and enumerated service labels with no echoed free text", () => {
    const email = formatStudioInquiryConfirmationEmail(inquiry.services);
    const combined = `${email.subject}\n${email.text}\n${email.html}`;
    expect(combined).toContain("Recording");
    expect(combined).toContain("Audio & podcast production");
    expect(combined).not.toContain(inquiry.name);
    expect(combined).not.toContain(inquiry.bandOrProjectName ?? "");
    expect(combined).not.toContain(inquiry.email);
    expect(combined).not.toContain(inquiry.projectDetails ?? "");
    expect(combined).not.toContain(inquiry.musicLinks ?? "");
  });
});
