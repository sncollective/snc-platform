import { describe, it, expect } from "vitest";

import {
  FEATURE_FLAGS,
  ALL_FEATURES_ON,
  FEATURE_LABELS,
  LAUNCH_MODES,
  parseLaunchMode,
  type FeatureFlag,
  type LaunchMode,
} from "../src/index.js";

describe("FEATURE_FLAGS", () => {
  it("contains 5 flag names", () => {
    expect(FEATURE_FLAGS).toHaveLength(5);
  });

  it("includes expected flags", () => {
    const expected: FeatureFlag[] = [
      "subscription",
      "merch",
      "booking",
      "emissions",
      "federation",
    ];
    expect([...FEATURE_FLAGS]).toStrictEqual(expected);
  });
});

describe("LAUNCH_MODES", () => {
  it("lists the full platform first and the minimal launch surface second", () => {
    expect(LAUNCH_MODES).toStrictEqual(["full", "minimal"]);
  });
});

describe("parseLaunchMode", () => {
  it.each([
    ["undefined (the variable is not set)", undefined],
    ["an empty string (the variable is set to nothing)", ""],
  ])("defaults %s to full, so local development and Demo need no setting", (_name, raw) => {
    expect(parseLaunchMode(raw)).toBe("full");
  });

  it.each(["full", "minimal"] as const)("accepts %s as built", (mode) => {
    expect(parseLaunchMode(mode)).toBe(mode);
  });

  it.each([
    ["a differently cased minimal", "Minimal"],
    ["an upper-case full", "FULL"],
    ["a staging-like value", "staging"],
    ["a boolean spelled out", "true"],
    ["a padded full", " full "],
  ])("throws on %s instead of falling back", (_name, raw) => {
    expect(() => parseLaunchMode(raw)).toThrow(Error);
    expect(() => parseLaunchMode(raw)).toThrow(/VITE_LAUNCH_MODE/);
  });

  it("narrows a recognised value to the LaunchMode union", () => {
    const mode: LaunchMode = parseLaunchMode("minimal");
    expect(mode).toBe("minimal");
  });
});

describe("ALL_FEATURES_ON", () => {
  it("has all keys set to true", () => {
    for (const flag of FEATURE_FLAGS) {
      expect(ALL_FEATURES_ON[flag]).toBe(true);
    }
  });

  it("has exactly the same keys as FEATURE_FLAGS", () => {
    expect(Object.keys(ALL_FEATURES_ON).sort()).toStrictEqual(
      [...FEATURE_FLAGS].sort(),
    );
  });
});

describe("FEATURE_LABELS", () => {
  it("has exactly the same keys as FEATURE_FLAGS", () => {
    expect(Object.keys(FEATURE_LABELS).sort()).toStrictEqual(
      [...FEATURE_FLAGS].sort(),
    );
  });

  it("every entry has a non-empty name and description", () => {
    for (const flag of FEATURE_FLAGS) {
      const label = FEATURE_LABELS[flag];
      expect(label.name.length).toBeGreaterThan(0);
      expect(label.description.length).toBeGreaterThan(0);
    }
  });
});
