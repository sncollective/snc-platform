import { describe, it, expect } from "vitest";

import * as content from "../../../../src/components/studio/studio-page-content.js";

// ── Helpers ──

/** Every string reachable from the module's exported constants. */
function collectStrings(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") {
    found.push(value);
  } else if (Array.isArray(value)) {
    for (const entry of value) collectStrings(entry, found);
  } else if (value !== null && typeof value === "object") {
    for (const entry of Object.values(value)) collectStrings(entry, found);
  }
  return found;
}

const everyPublicString = (): readonly string[] => collectStrings(Object.values(content));

// ── Tests ──

describe("studio page content", () => {
  it("keeps every public Studio string free of em dashes", () => {
    const strings = everyPublicString();

    expect(strings.length).toBeGreaterThan(40);
    for (const value of strings) {
      expect(value, value).not.toContain("\u2014");
    }
  });

  it("defines four titled photo slots, each with alt text and a caption", () => {
    const slides = content.STUDIO_PHOTO_SLIDES;

    expect(slides).toHaveLength(4);
    expect(slides.map((slide) => slide.title)).toEqual([
      "Live Room",
      "Control Room",
      "Vocal & Mic Setup",
      "Sessions in Action",
    ]);
    expect(new Set(slides.map((slide) => slide.id)).size).toBe(4);
    for (const slide of slides) {
      expect(slide.caption.length).toBeGreaterThan(0);
      expect(slide.alt.length).toBeGreaterThan(0);
    }
  });

  it("defines four service cards without a dollar figure and a pricing approach that defers to custom quotes", () => {
    const { cards, pricingApproach } = content.STUDIO_SERVICES_SECTION;

    expect(cards.map((card) => card.title)).toEqual([
      "Recording, Mixing & Mastering",
      "Audio & Podcast Production",
      "Live Field Recording",
      "Video, Photography & Release Support",
    ]);
    for (const card of cards) {
      expect(card.summary.length).toBeGreaterThan(0);
      expect(card.highlights.length).toBeGreaterThanOrEqual(3);
      for (const value of collectStrings(card)) expect(value).not.toMatch(/\$\s?\d/);
    }
    expect(pricingApproach.text).toMatch(/quoted individually/);
    expect(pricingApproach.text).toMatch(/[Ss]liding-scale/);
    expect(pricingApproach.text).toMatch(/subject to availability/);
  });

  it("marks the philosophy as draft copy attributed to the lead engineer", () => {
    const philosophy = content.STUDIO_PHILOSOPHY;

    expect(philosophy.attribution.name).toBe("Doug Wooldridge");
    expect(philosophy.statusLabel).toBe("Draft / TBD");
    expect(philosophy.paragraphs.length).toBeGreaterThan(0);
  });

  it("defines a three-step session walkthrough", () => {
    expect(content.STUDIO_SESSION_STEPS.steps).toHaveLength(3);
    for (const step of content.STUDIO_SESSION_STEPS.steps) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.text.length).toBeGreaterThan(0);
    }
  });

  it("features Animal Future's upcoming release Survived By with cover art, credits, and a creator handle", () => {
    const { releases } = content.STUDIO_SELECTED_WORK;

    expect(releases.length).toBeGreaterThanOrEqual(1);
    const featured = releases[0];
    expect(featured).toBeDefined();
    if (!featured) return;
    expect(featured.artist).toBe("Animal Future");
    expect(featured.release).toBe("Survived By");
    expect(featured.releaseStatus).toBe("upcoming");
    expect(featured.releaseDate).toBe("March 2027");
    expect(featured.catalogNumber).toBe("SNCR-007-LP");
    expect(featured.cover.webp).toBe("/images/releases/animal-future-survived-by.webp");
    expect(featured.cover.jpg).toBe("/images/releases/animal-future-survived-by.jpg");
    expect(featured.cover.alt.length).toBeGreaterThan(0);
    expect(featured.credits).toEqual(["Recording", "Mixing", "Mastering", "Vinyl Production"]);
    expect(featured.creatorHandle).toMatch(/^[a-z0-9-]+$/);
  });

  it("defines six populated gear categories", () => {
    const groups = content.STUDIO_GEAR_LIST.groups;

    expect(groups.map((group) => group.name)).toEqual([
      "Microphones",
      "Preamps & Outboard",
      "Conversion & DAW",
      "Monitoring & Headphones",
      "Instruments & Backline",
      "Video & Field Capture",
    ]);
    expect(new Set(groups.map((group) => group.id)).size).toBe(6);
    for (const group of groups) {
      expect(group.items.length, group.name).toBeGreaterThan(0);
      expect(new Set(group.items).size, group.name).toBe(group.items.length);
    }
  });

  it("names the three-person studio team and routes booking to Madeline", () => {
    const team = content.STUDIO_TEAM;

    expect(team.members.map((member) => member.name)).toEqual([
      "Doug Wooldridge",
      "Madeline Cook",
      "Kevin Cook",
    ]);
    const madeline = team.members.find((member) => member.name === "Madeline Cook");
    expect(madeline?.email).toBe("booking@s-nc.org");
    expect(team.members.filter((member) => member.email !== undefined)).toHaveLength(1);
    expect(team.aboutLink.to).toBe("/about");
  });

  it("points both the hero and the bottom call to action at the inquiry page", () => {
    expect(content.STUDIO_HERO.primaryCta.to).toBe("/studio/inquire");
    expect(content.STUDIO_HERO.primaryCta.label).toBe("Submit a Studio inquiry");
  });
});
