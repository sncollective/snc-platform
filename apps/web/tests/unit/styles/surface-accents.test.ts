import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * Structural contracts for the brand accent surfaces: spines, imprint top bars, the broadcast
 * monitor frame, the Studio brass accents and the creator sleeve. The contrast of every token
 * pair these consume is verified in token-contrast.test.ts; this file pins how the surfaces
 * consume them, so the two failure modes the accents were designed against cannot return:
 *   - an accent bar drawn as a border pinches at a rounded card's corners, so every bar is an
 *     absolutely positioned pseudo-element clipped by its container;
 *   - a dark-mode top sheen under a colored top bar curves out from under the bar as a pale
 *     second edge, so every bar-carrying surface takes the barred depth.
 *
 * The landing event card is read here too: it wears the same Wave 4 dressing (card depth, a
 * voice hover, a solid imprint badge and outlined controls) without a top bar of its own.
 */

const WEB_SRC_DIR = resolve(import.meta.dirname, "../../../src");

const CONTENT_CARD = "components/content/content-card.module.css";
const CHANNEL_CARD = "components/landing/channel-card.module.css";
const SERVICE_SECTION = "components/studio/studio-service-section.module.css";
const SELECTED_WORK = "components/studio/studio-selected-work.module.css";
const PHILOSOPHY = "components/studio/studio-philosophy.module.css";
const STUDIO_HERO = "components/studio/studio-hero.module.css";
const LIVE_ROUTE = "routes/live.module.css";
const CHAT_PANEL = "components/chat/chat-panel.module.css";
const CREATOR_HEADER = "components/creator/creator-header.module.css";
const GLOBAL_PLAYER = "components/media/global-player.module.css";
const AUTH_FORM = "components/auth/auth-form.module.css";
const PRIVACY_ROUTE = "routes/privacy.module.css";
const LANDING_PRICING = "components/landing/landing-pricing.module.css";
const LANDING_HERO = "components/landing/hero-section.module.css";
const LANDING_EVENT_CARD = "components/landing/event-card.module.css";

type Surface = readonly [file: string, barOwner: string, clippingFrame: string];

/*
 * Surfaces that draw a colored top bar as a `::before`, and so must take the barred depth. The
 * bar owner is the selector that carries the bar and the barred shadow; the clipping frame is the
 * rounded box that clips it (the base card when the bar belongs to a modifier class).
 */
const TOP_BAR_SURFACES: readonly Surface[] = [
  [CONTENT_CARD, ".showcaseItem:not(.cardNoThumbnail)", ".card"],
  [CHANNEL_CARD, ".card", ".card"],
  [SERVICE_SECTION, ".card", ".card"],
  [SELECTED_WORK, ".card", ".card"],
  [LIVE_ROUTE, ".streamInfo", ".streamInfo"],
  [LIVE_ROUTE, ".scheduledChat", ".scheduledChat"],
  [CHAT_PANEL, ".panel", ".panel"],
];

/** Editorial frames that draw a left spine: `::before`, or `::after` where `::before` is taken. */
const SPINE_SURFACES: readonly (readonly [file: string, owner: string, pseudo: string, frame: string])[] = [
  [LANDING_PRICING, ".sectionElevated", "::before", ".sectionElevated"],
  [CONTENT_CARD, ".cardNoThumbnail", "::after", ".card"],
  [SERVICE_SECTION, ".pricing", "::before", ".pricing"],
  [PHILOSOPHY, ".block", "::before", ".block"],
  [STUDIO_HERO, ".demoNote", "::before", ".demoNote"],
  [PRIVACY_ROUTE, ".statement", "::before", ".statement"],
  [AUTH_FORM, ".card", "::before", ".card"],
];

/*
 * Left-spined callout boxes. A rail clipped inside a rounded top-left or bottom-left corner has
 * its ends pinched into crescents, so every callout frame squares its left corners and rounds only
 * the right pair. (The landing hero is not a callout: it sits on the open canvas with no spine. A
 * thumbnail-less card is a media frame, not a callout.)
 */
const SQUARE_LEFT_CORNER_FRAMES: readonly (readonly [file: string, frame: string])[] = [
  [LANDING_PRICING, ".sectionElevated"],
  [SERVICE_SECTION, ".pricing"],
  [PHILOSOPHY, ".block"],
  [STUDIO_HERO, ".demoNote"],
  [PRIVACY_ROUTE, ".statement"],
  [AUTH_FORM, ".card"],
];

const FLAIR_FILES = [
  CONTENT_CARD,
  CHANNEL_CARD,
  LANDING_HERO,
  LANDING_PRICING,
  SERVICE_SECTION,
  SELECTED_WORK,
  PHILOSOPHY,
  STUDIO_HERO,
  LIVE_ROUTE,
  CHAT_PANEL,
  CREATOR_HEADER,
  GLOBAL_PLAYER,
  PRIVACY_ROUTE,
  AUTH_FORM,
] as const;

function read(file: string): string {
  return readFileSync(resolve(WEB_SRC_DIR, file), "utf-8");
}

function escape(selector: string): string {
  return selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Every body declared for exactly this selector (media queries included); `::before` never matches. */
function ruleBodies(css: string, selector: string): string[] {
  return [...css.matchAll(new RegExp(`(?:^|[}\\s])${escape(selector)}\\s*\\{([^}]*)\\}`, "g"))].map(
    (match) => match[1] ?? "",
  );
}

function rule(css: string, selector: string, file: string): string {
  const bodies = ruleBodies(css, selector);
  expect(bodies, `${file} should define ${selector}`).toHaveLength(1);
  return bodies[0] ?? "";
}

type Specificity = readonly [ids: number, classes: number, types: number];

/** Specificity of a compound selector as CSS computes it (ids, then classes and pseudo-classes). */
function specificity(selector: string): Specificity {
  const ids = selector.match(/#[\w-]+/g)?.length ?? 0;
  const classes = selector.match(/\.[\w-]+|:(?:not\()?\.[\w-]+\)?|\[[^\]]+\]/g)?.length ?? 0;
  return [ids, classes, 0];
}

function outranks(left: Specificity, right: Specificity): boolean {
  for (const index of [0, 1, 2] as const) {
    if ((left[index] ?? 0) !== (right[index] ?? 0)) return (left[index] ?? 0) > (right[index] ?? 0);
  }
  return false;
}

/** True when a frame's left corners are square: both left radii declared 0, or a four-value radius that opens and closes with 0. */
function hasSquareLeftCorners(frameRules: string): boolean {
  if (
    /border-top-left-radius:\s*0;/.test(frameRules) &&
    /border-bottom-left-radius:\s*0;/.test(frameRules)
  ) {
    return true;
  }
  const radii = frameRules.match(/border-radius:\s*([^;]+);/)?.[1]?.trim().split(/\s+/);
  return radii?.length === 4 && radii[0] === "0" && radii[3] === "0";
}

describe("surface accents", () => {
  it.each(TOP_BAR_SURFACES)("draws the %s %s top bar as a clipped rule over the barred depth", (file, owner, frame) => {
    const css = read(file);
    const bar = rule(css, `${owner}::before`, file);

    expect(bar).toContain("position: absolute");
    expect(bar).toMatch(/top:\s*0;/);
    expect(bar).toMatch(/left:\s*0;/);
    expect(bar).toMatch(/right:\s*0;/);
    expect(bar).toMatch(/height:\s*[23]px;/);
    expect(bar).toContain("pointer-events: none");

    // The frame is the clipping box: positioned, and clipping its corners over the bar.
    const frameRules = ruleBodies(css, frame).join("\n");
    expect(frameRules, `${file} ${frame}`).toContain("position: relative");
    expect(frameRules, `${file} ${frame}`).toContain("overflow: hidden");

    // The bar owner takes the barred depth and never brings a top sheen back.
    const ownerRules = ruleBodies(css, owner);
    expect(ownerRules.some((body) => /box-shadow:[^;]*var\(--surface-depth-card-barred\)/.test(body))).toBe(true);
    for (const body of ownerRules) {
      for (const shadow of body.match(/box-shadow:[^;]+;/g) ?? []) {
        expect(shadow, `${file} ${owner} ${shadow.trim()}`).not.toMatch(/var\(--surface-depth-card\)/);
        expect(shadow, `${file} ${owner} ${shadow.trim()}`).not.toMatch(/inset 0 1px 0/);
      }
    }
    // Where the owner is a modifier of the frame, its barred shadow must outrank the frame's own.
    if (owner !== frame) {
      const ownerRank = specificity(owner);
      const frameRank = specificity(frame);
      expect(outranks(ownerRank, frameRank), `${owner} should outrank ${frame}`).toBe(true);
    }
  });

  it.each(SPINE_SURFACES)("draws the %s %s spine as a clipped %s", (file, owner, pseudo, frame) => {
    const css = read(file);
    const spine = rule(css, `${owner}${pseudo}`, file);

    expect(spine).toContain("position: absolute");
    expect(spine).toMatch(/top:\s*0;/);
    expect(spine).toMatch(/bottom:\s*0;/);
    expect(spine).toMatch(/left:\s*0;/);
    expect(spine).toMatch(/width:\s*[3-5]px;/);
    expect(spine).toContain("pointer-events: none");

    const frameRules = ruleBodies(css, frame).join("\n");
    expect(frameRules, `${file} ${frame}`).toContain("position: relative");
    expect(frameRules, `${file} ${frame}`).toContain("overflow: hidden");
    // The spine's color is an accent resolved by scope, never a raw pigment or a fixed voice.
    expect(spine).toMatch(/background:\s*var\(--(?:item-unit-accent|color-accent)/);
  });

  it.each(SQUARE_LEFT_CORNER_FRAMES)("ends the %s %s spine rail at square left corners", (file, frame) => {
    const frameRules = ruleBodies(read(file), frame).join("\n");
    expect(hasSquareLeftCorners(frameRules), `${file} ${frame} left corners`).toBe(true);
  });

  it("sets the landing hero on the open canvas: no spine, no card, one hairline below", () => {
    const css = read(LANDING_HERO);
    // `.hero` has a second body inside the tablet layout query; every body is read together.
    const hero = ruleBodies(css, ".hero").join("\n");

    // No boxed card: no fill, no cast shadow, no radius, and no pseudo-element spine at all.
    expect(hero).not.toMatch(/background|box-shadow|border-radius/);
    expect(css).not.toMatch(/\.hero::(?:before|after)/);
    // The band's only edge is the hairline that separates it from the sections below.
    expect(hero).toContain("border-bottom: 1px solid var(--color-border)");

    // The accent moved off the heading (it carried an underline) to a short centered rule of its own.
    expect(ruleBodies(css, ".heading").join("\n")).not.toMatch(/border/);
    const accentRule = rule(css, ".rule", LANDING_HERO);
    expect(accentRule).toContain("background: var(--color-accent)");
    expect(accentRule).toMatch(/margin:\s*var\(--space-lg\) auto;/);
  });

  it("draws no accent bar as a border, and keeps the excluded flourishes off", () => {
    for (const file of FLAIR_FILES) {
      const css = read(file);
      // A border-left or border-top of 2px or more on a rounded card pinches at its corners.
      expect(css, file).not.toMatch(/border-(?:left|top):\s*(?:[2-9]|\d{2,})px solid/);
      // Deliberately left out of the selection: tabular mono figures, hairline double rules and
      // any paper-grain overlay.
      expect(css, file).not.toMatch(/tabular-nums/);
      expect(css, file).not.toMatch(/border[a-z-]*:\s*3px double/);
      expect(css, file).not.toMatch(/feTurbulence/);
    }
  });

  it("frames the seated /live player with a bezel overlay in the route's accent border", () => {
    const css = read(GLOBAL_PLAYER);
    const bezel = rule(css, '.expanded[data-route="tv"]::before', GLOBAL_PLAYER);

    expect(bezel).toContain("box-shadow: inset 0 0 0 1px var(--color-accent-border)");
    expect(bezel).toContain("border-radius: inherit");
    expect(bezel).toContain("pointer-events: none");
    // The bezel exists only where the root layout seats the player in the TV voice.
    expect(css.match(/\.expanded\[data-route="tv"\]::before/g)).toHaveLength(1);
    // The frame keeps its 2px route-resolved radius on /live.
    expect(css).toContain("--video-border-radius: var(--radius-md)");
    expect(css).toContain("border-radius: var(--radius-md)");
  });

  it("keeps the /live monitor frame to a single accent color", () => {
    const live = read(LIVE_ROUTE);

    // `.streamInfo` has a second body inside the phone layout query; its base rule carries the frame.
    for (const selector of [".streamInfo", ".scheduledChat"]) {
      expect(rule(live, `${selector}::before`, LIVE_ROUTE)).toContain("background: var(--color-accent)");
      expect(ruleBodies(live, selector)[0], selector).toContain("border: 1px solid var(--color-accent-border)");
    }
    expect(rule(read(CHAT_PANEL), ".panel::before", CHAT_PANEL)).toContain("background: var(--color-accent)");
    // No multi-color strip stands in for the rule (the comment above names the exclusion).
    expect(live.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/smpte/i);
  });

  it("dresses the Studio brass chip and the channel card's playout pill as solid voice pairs", () => {
    // The chip takes the accent under its paired ink, the pair the page's primary CTA already uses.
    const chip = rule(read(SELECTED_WORK), ".brassChip", SELECTED_WORK);
    expect(chip).toContain("background: var(--color-accent)");
    expect(chip).toContain("color: var(--color-on-accent)");
    expect(chip).toContain("border-radius: var(--radius-imprint)");

    const channelCard = read(CHANNEL_CARD);
    const pill = rule(channelCard, ".nowPlayingBadge", CHANNEL_CARD);
    expect(pill).toContain("background: var(--item-unit-accent, var(--color-accent))");
    expect(pill).toContain("color: var(--item-unit-on-accent, var(--color-on-accent))");
    expect(pill).toContain("border-radius: var(--radius-imprint)");
    // The live tally stays the calm shared status ink: it is a state, not an identity.
    expect(rule(channelCard, ".liveBadge", CHANNEL_CARD)).toContain("color: var(--color-error)");
  });

  it("dresses the landing event card in the Wave 4 card depth and lifts it on its voice", () => {
    const css = read(LANDING_EVENT_CARD);
    const card = ruleBodies(css, ".card").join("\n");

    // #9: the shared card depth, filling its grid row so paired cards end level, and easing
    // the hover between the two shadows.
    expect(card).toContain("box-shadow: var(--surface-depth-card)");
    expect(card).toContain("height: 100%");
    expect(card).toContain("min-width: 0");
    expect(card).toContain(
      "transition: border-color var(--duration-normal) var(--ease-default)",
    );
    // The hover takes the item's voice (the route accent when it has none) over the cast shadow.
    const hover = rule(css, ".card:hover", LANDING_EVENT_CARD);
    expect(hover).toContain("border-color: var(--item-unit-accent, var(--color-accent))");
    expect(hover).toContain("box-shadow: var(--shadow-sm)");
  });

  it("dresses the event type as a solid imprint badge in the event's voice pair", () => {
    const css = read(LANDING_EVENT_CARD);
    const badge = rule(css, ".typeTag", LANDING_EVENT_CARD);

    // #3: accent under its paired ink, the opaque pair the channel card's playout pill uses.
    expect(badge).toContain("display: inline-flex");
    expect(badge).toContain("background: var(--item-unit-accent, var(--color-accent))");
    expect(badge).toContain("color: var(--item-unit-on-accent, var(--color-on-accent))");
    expect(badge).toContain("border-radius: var(--radius-imprint)");
    expect(badge).toContain("font-weight: 700");
    expect(badge).toContain("text-transform: uppercase");

    // The date badge gains a subtle accent edge and tabular figures for the day.
    expect(ruleBodies(css, ".dateBadge").join("\n")).toContain(
      "border: 1px solid var(--color-accent-subtle)",
    );
    expect(rule(css, ".day", LANDING_EVENT_CARD)).toContain("font-variant-numeric: tabular-nums");
  });

  it("gives the event card's bell and ticket link one outlined control boundary", () => {
    const css = read(LANDING_EVENT_CARD);

    for (const selector of [".remindButton", ".actionLink"]) {
      // `.actionLink` also carries the shared phone-placement bodies; the one body that draws
      // the control's own border must draw it with the strong edge over the surface fill.
      const outlined = ruleBodies(css, selector).filter((body) => /(?:^|\n)\s*border:/.test(body));
      expect(outlined, selector).toHaveLength(1);
      expect(outlined[0]).toContain("border: 1px solid var(--color-border-strong)");
      expect(outlined[0]).toContain("background: var(--color-surface)");
    }
    // Hover and the set-reminder state name the accent explicitly; a set reminder keeps the tint.
    expect(rule(css, ".remindButton:hover", LANDING_EVENT_CARD)).toContain(
      "border-color: var(--color-accent)",
    );
    expect(rule(css, ".actionLink:hover", LANDING_EVENT_CARD)).toContain(
      "background: var(--color-accent-bg)",
    );
    const reminded = rule(css, ".reminded", LANDING_EVENT_CARD);
    expect(reminded).toContain("background: var(--color-accent-bg)");
    expect(reminded).toContain("border-color: var(--color-accent)");
  });

  it("sets the Studio icon wells on the accent field behind the accent-cut edge", () => {
    const well = rule(read(SERVICE_SECTION), ".iconWrap", SERVICE_SECTION);

    expect(well).toContain("background: var(--color-accent-bg)");
    expect(well).toContain("border: 1px solid var(--color-accent-border)");
    expect(well).toContain("color: var(--color-accent)");
  });

  it("gives the creator sleeve a brand top rule, ring and halo, and no background wash", () => {
    const css = read(CREATOR_HEADER);

    // The rule wears the ring: on paper that is the brand cut halfway into the ink so it clears 3:1.
    expect(rule(css, ".bannerWrapper::before", CREATOR_HEADER)).toContain(
      "background: var(--creator-brand-ring)",
    );
    const avatar = rule(css, ".avatarWrapper", CREATOR_HEADER);
    // The positioned banner would otherwise paint over the static avatar that overlaps it.
    expect(avatar).toContain("position: relative");
    expect(avatar).toContain("border: 3px solid var(--creator-brand-ring)");
    expect(avatar).toContain("box-shadow: 0 0 0 3px var(--creator-brand-halo)");
    for (const selector of [".header", ".profileSection"]) {
      expect(rule(css, selector, CREATOR_HEADER), selector).not.toMatch(/background|gradient|box-shadow/);
    }
  });
});
