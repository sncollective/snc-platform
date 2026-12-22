import { describe, expect, it, vi } from "vitest";

const { mockIsFeatureEnabled } = vi.hoisted(() => ({ mockIsFeatureEnabled: vi.fn() }));

vi.mock("../../../src/lib/config.js", () => ({
  isFeatureEnabled: mockIsFeatureEnabled,
}));

import { getAuthMenuItems } from "../../../src/config/auth-menu-items.js";

describe("getAuthMenuItems", () => {
  const subscriptions = (items: readonly { key: string }[]): { key: string } | undefined =>
    items.find((item) => item.key === "subscriptions");

  it("offers Subscriptions while the subscription feature is on", () => {
    mockIsFeatureEnabled.mockReturnValue(true);

    expect(subscriptions(getAuthMenuItems([], false))).toBeDefined();
  });

  it("offers Subscriptions to a Founder Supporter even while the feature is off", () => {
    mockIsFeatureEnabled.mockReturnValue(false);

    expect(subscriptions(getAuthMenuItems([], true))).toMatchObject({
      key: "subscriptions",
      to: "/settings/subscriptions",
      label: "Subscriptions",
    });
  });

  it("hides Subscriptions from everyone else while the feature is off", () => {
    mockIsFeatureEnabled.mockReturnValue(false);

    expect(subscriptions(getAuthMenuItems([], false))).toBeUndefined();
    expect(subscriptions(getAuthMenuItems(["stakeholder"], false))).toBeUndefined();
  });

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
