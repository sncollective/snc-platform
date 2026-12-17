import { describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/config.js", () => ({
  isFeatureEnabled: () => false,
}));

import { getAuthMenuItems } from "../../../src/config/auth-menu-items.js";

describe("getAuthMenuItems", () => {
  it("shows Studio Inquiries for stakeholder role", () => {
    const items = getAuthMenuItems(["stakeholder"]);
    expect(items).toContainEqual(
      expect.objectContaining({
        key: "studio-inquiries",
        to: "/studio/inquiries",
        label: "Studio Inquiries",
      }),
    );
  });

  it("shows Studio Inquiries for admin role", () => {
    const items = getAuthMenuItems(["admin"]);
    expect(items).toContainEqual(
      expect.objectContaining({
        key: "studio-inquiries",
        to: "/studio/inquiries",
        label: "Studio Inquiries",
      }),
    );
  });

  it("hides Studio Inquiries for ordinary authenticated users", () => {
    const items = getAuthMenuItems([]);
    expect(items.find((item) => item.key === "studio-inquiries")).toBeUndefined();
  });
});
