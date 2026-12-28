import { describe, expect, it } from "vitest";

import {
  addUsFederalBusinessDays,
  ALLOWED_DMCA_NOTICE_TRANSITIONS,
  DmcaAgentConfigResponseSchema,
  isAllowedDmcaNoticeTransition,
  isUsFederalHolidayDate,
} from "../src/dmca.js";

const easternNoon = (date: string): Date => new Date(`${date}T17:00:00.000Z`);

describe("US federal business-day calendar", () => {
  it("does not count the Eastern receipt date, even when it is the next UTC day", () => {
    const received = new Date("2026-01-06T03:00:00.000Z"); // Monday, 22:00 Eastern.

    expect(addUsFederalBusinessDays(received, 0).toISOString()).toBe(received.toISOString());
    expect(addUsFederalBusinessDays(received, 1).toISOString()).toBe("2026-01-07T03:00:00.000Z");
  });

  it("skips weekends and computes the exact 10/14-day window across MLK Day", () => {
    const received = new Date("2026-01-06T03:00:00.000Z");

    expect(addUsFederalBusinessDays(received, 10).toISOString()).toBe("2026-01-21T03:00:00.000Z");
    expect(addUsFederalBusinessDays(received, 14).toISOString()).toBe("2026-01-27T03:00:00.000Z");
  });

  it("preserves Eastern wall-clock time across the spring DST transition", () => {
    const received = new Date("2026-02-27T14:30:00.000Z"); // Friday, 09:30 Eastern.

    expect(addUsFederalBusinessDays(received, 6).toISOString()).toBe("2026-03-09T13:30:00.000Z");
  });

  it.each([
    ["New Year's Day", "2026-01-01"],
    ["MLK Jr. Day", "2026-01-19"],
    ["Washington's Birthday", "2026-02-16"],
    ["Memorial Day", "2026-05-25"],
    ["Juneteenth", "2026-06-19"],
    ["Independence Day", "2026-07-03"],
    ["Labor Day", "2026-09-07"],
    ["Columbus Day", "2026-10-12"],
    ["Veterans Day", "2026-11-11"],
    ["Thanksgiving Day", "2026-11-26"],
    ["Christmas Day", "2026-12-25"],
    ["Juneteenth Sunday observance", "2022-06-20"],
    ["New Year's Day Saturday observance on Dec 31", "2021-12-31"],
  ])("recognizes %s", (_name, date) => {
    expect(isUsFederalHolidayDate(easternNoon(date))).toBe(true);
  });

  it("skips Inauguration Day and its Sunday-to-Monday observance", () => {
    expect(isUsFederalHolidayDate(easternNoon("2029-01-20"))).toBe(true);
    expect(isUsFederalHolidayDate(easternNoon("2041-01-20"))).toBe(false);
    expect(isUsFederalHolidayDate(easternNoon("2041-01-21"))).toBe(true);
    expect(isUsFederalHolidayDate(easternNoon("2026-01-20"))).toBe(false);
  });

  it("uses Eastern holiday boundaries rather than the UTC date", () => {
    expect(isUsFederalHolidayDate(new Date("2026-07-04T02:00:00.000Z"))).toBe(true);
    expect(isUsFederalHolidayDate(new Date("2026-07-05T04:00:00.000Z"))).toBe(false);
  });
});

describe("DMCA contracts", () => {
  it("requires counter-notices to resolve through restoration or litigation hold", () => {
    expect(ALLOWED_DMCA_NOTICE_TRANSITIONS.counter_notice_received).not.toContain("closed");
    expect(isAllowedDmcaNoticeTransition("counter_notice_received", "closed")).toBe(false);
    expect(isAllowedDmcaNoticeTransition("counter_notice_received", "restored")).toBe(true);
    expect(isAllowedDmcaNoticeTransition("counter_notice_received", "litigation_hold")).toBe(true);
  });

  it("describes the public pending-agent response without fabricating registration", () => {
    const pending = DmcaAgentConfigResponseSchema.parse({
      registrationPending: true,
      agent: null,
      fallbackEmail: "admin@s-nc.org",
      repeatInfringerThreshold: 3,
      repeatInfringerWindowDays: 365,
      counterNoticeMinBusinessDays: 10,
      counterNoticeMaxBusinessDays: 14,
    });

    expect(pending.registrationPending).toBe(true);
    expect(pending.agent).toBeNull();
  });
});
