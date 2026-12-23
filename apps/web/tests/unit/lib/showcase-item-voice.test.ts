import { describe, expect, it } from "vitest";

import {
  itemUnitStyle,
  resolveContentItemVoice,
  resolveEventItemVoice,
} from "../../../src/lib/showcase-item-voice.js";

describe("showcase item voice fallback", () => {
  it.each([
    ["audio", "records"],
    ["video", "tv"],
    ["podcast", "studio"],
    ["studio-audio", "studio"],
    ["written", "parent"],
    ["none", "parent"],
    [null, "parent"],
    [undefined, "parent"],
    ["future-type", "parent"],
  ] as const)("maps content type %s to %s", (contentType, expected) => {
    expect(resolveContentItemVoice(contentType)).toBe(expected);
  });

  it.each([
    ["show", "tv"],
    ["recording-session", "studio"],
    ["meeting", "parent"],
    [null, "parent"],
  ] as const)("maps event type %s to %s", (eventType, expected) => {
    expect(resolveEventItemVoice(eventType)).toBe(expected);
  });

  it("emits each unit's accent with that voice's paired on-accent ink, and nothing for parent", () => {
    expect(itemUnitStyle("tv")).toEqual({
      "--item-unit-accent": "var(--voice-tv-accent)",
      "--item-unit-on-accent": "var(--voice-tv-on-accent)",
    });
    expect(itemUnitStyle("records")).toEqual({
      "--item-unit-accent": "var(--voice-records-accent)",
      "--item-unit-on-accent": "var(--voice-records-on-accent)",
    });
    expect(itemUnitStyle("studio")).toEqual({
      "--item-unit-accent": "var(--voice-studio-accent)",
      "--item-unit-on-accent": "var(--voice-studio-on-accent)",
    });
    expect(itemUnitStyle("parent")).toBeUndefined();
  });
});
