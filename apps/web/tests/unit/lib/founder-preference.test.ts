import { describe, expect, it } from "vitest";

import type { FounderPreferenceRead } from "@snc/shared";

import {
  FOUNDER_PREFERENCE_OTHER_REQUIRED,
  isFounderPreferenceKey,
  toFounderPreferenceWrite,
  validateFounderPreference,
} from "../../../src/lib/founder-preference.js";

const read = (overrides: Partial<FounderPreferenceRead>): FounderPreferenceRead => ({
  option: "first_party_content",
  otherText: null,
  isListed: true,
  ...overrides,
});

describe("isFounderPreferenceKey", () => {
  it("accepts the configured keys and refuses anything else", () => {
    for (const key of [
      "first_party_content",
      "artists_repertoire",
      "creator_services",
      "events_live_shows",
      "platform_community",
      "other",
    ]) {
      expect(isFounderPreferenceKey(key)).toBe(true);
    }
    expect(isFounderPreferenceKey("retired_option")).toBe(false);
    expect(isFounderPreferenceKey("")).toBe(false);
  });
});

describe("toFounderPreferenceWrite", () => {
  it("maps a listed stored preference into the write shape", () => {
    expect(toFounderPreferenceWrite(read({ option: "artists_repertoire" }))).toEqual({
      option: "artists_repertoire",
      otherText: null,
    });
  });

  it("keeps the text only for the Other option", () => {
    expect(toFounderPreferenceWrite(read({ option: "other", otherText: "More live sessions" }))).toEqual({
      option: "other",
      otherText: "More live sessions",
    });
    expect(
      toFounderPreferenceWrite(read({ option: "first_party_content", otherText: "stray text" })),
    ).toEqual({ option: "first_party_content", otherText: null });
  });

  it("returns null for an unlisted (archived) key and for no preference", () => {
    expect(toFounderPreferenceWrite(read({ option: "retired_option", isListed: false }))).toBeNull();
    expect(toFounderPreferenceWrite(null)).toBeNull();
  });
});

describe("validateFounderPreference", () => {
  it("accepts no preference", () => {
    expect(validateFounderPreference(null)).toEqual({ ok: true, preference: null });
  });

  it("accepts a listed option without text", () => {
    expect(validateFounderPreference({ option: "events_live_shows", otherText: null })).toEqual({
      ok: true,
      preference: { option: "events_live_shows", otherText: null },
    });
  });

  it("accepts Other with non-blank text", () => {
    expect(validateFounderPreference({ option: "other", otherText: " More live sessions " })).toMatchObject({
      ok: true,
    });
  });

  it("refuses Other with null, empty or blank text", () => {
    for (const otherText of [null, "", "   "]) {
      expect(validateFounderPreference({ option: "other", otherText })).toEqual({
        ok: false,
        message: FOUNDER_PREFERENCE_OTHER_REQUIRED,
      });
    }
  });

  it("refuses Other text beyond the shared cap", () => {
    expect(validateFounderPreference({ option: "other", otherText: "x".repeat(281) })).toMatchObject({
      ok: false,
    });
  });
});
