import type { CSSProperties } from "react";

export type ShowcaseItemVoice = "parent" | "studio" | "tv" | "records";

export type ItemUnitStyle = CSSProperties & {
  readonly "--item-unit-accent": string;
  readonly "--item-unit-on-accent": string;
};

const CONTENT_VOICES: Readonly<Record<string, ShowcaseItemVoice>> = {
  audio: "records",
  video: "tv",
  podcast: "studio",
  "studio-audio": "studio",
  written: "parent",
  none: "parent",
};

const EVENT_VOICES: Readonly<Record<string, ShowcaseItemVoice>> = {
  show: "tv",
  "recording-session": "studio",
};

/*
 * Each unit carries its voice's accent with that accent's paired ink, so a solid pill on the card
 * reads as one guaranteed-contrast pair in either mode; a bare accent would leave the ink to guess.
 */
const UNIT_STYLES: Readonly<Record<Exclude<ShowcaseItemVoice, "parent">, ItemUnitStyle>> = {
  studio: {
    "--item-unit-accent": "var(--voice-studio-accent)",
    "--item-unit-on-accent": "var(--voice-studio-on-accent)",
  },
  tv: {
    "--item-unit-accent": "var(--voice-tv-accent)",
    "--item-unit-on-accent": "var(--voice-tv-on-accent)",
  },
  records: {
    "--item-unit-accent": "var(--voice-records-accent)",
    "--item-unit-on-accent": "var(--voice-records-on-accent)",
  },
};

export function resolveContentItemVoice(contentType: string | null | undefined): ShowcaseItemVoice {
  if (contentType === null || contentType === undefined) return "parent";
  return CONTENT_VOICES[contentType] ?? "parent";
}

export function resolveEventItemVoice(eventType: string | null | undefined): ShowcaseItemVoice {
  if (eventType === null || eventType === undefined) return "parent";
  return EVENT_VOICES[eventType] ?? "parent";
}

export function itemUnitStyle(voice: ShowcaseItemVoice): ItemUnitStyle | undefined {
  return voice === "parent" ? undefined : UNIT_STYLES[voice];
}
