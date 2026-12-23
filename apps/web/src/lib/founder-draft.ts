import { z, maxLength, safeParse } from "zod/mini";

import type { FounderCadence, FounderConfigResponse, FounderPreference } from "@snc/shared/founder";
import {
  FOUNDER_CADENCES,
  FOUNDER_PREFERENCE_KEYS,
  FOUNDER_PREFERENCE_OTHER_MAX_LENGTH,
} from "@snc/shared/founder-constants";

// ── Public Constants ──

export const FOUNDER_DRAFT_STORAGE_KEY = "snc:pending-founder-checkout";

/** How long a pending choice survives in `sessionStorage`: thirty minutes. */
export const FOUNDER_DRAFT_TTL_MS = 30 * 60 * 1000;

// ── Public Types ──

/** A visitor's pending Founder choice, kept while they leave to create an account. */
export interface FounderDraft {
  readonly cadence: FounderCadence;
  readonly amountCents: number;
  readonly preference: FounderPreference | null;
  /** When the draft was written, in epoch milliseconds. */
  readonly savedAt: number;
}

export type FounderDraftInput = Omit<FounderDraft, "savedAt">;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// ── Private Helpers ──

/**
 * The browser's `sessionStorage`, or `null` where there is none to use: during server rendering,
 * and in a browser that blocks storage access for the context (strict privacy settings, a sandboxed
 * frame), where merely reading the property throws.
 */
const defaultStorage = (): StorageLike | null => {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * The draft schema, bound to the live config's amount bounds and option keys, so a draft
 * written under an earlier config (a preset the operator retired, a changed floor) is refused
 * on read rather than restored into a form that cannot submit it.
 */
const draftSchema = (config: FounderConfigResponse) => {
  const optionKeys = config.preferenceOptions.map((option) => option.key);
  return z.object({
    cadence: z.enum(FOUNDER_CADENCES),
    amountCents: z.int().check(z.minimum(config.minAmountCents), z.maximum(config.maxAmountCents)),
    preference: z.nullable(
      z.object({
        // A known key that this config no longer offers is as stale as an unknown one.
        option: z.enum(FOUNDER_PREFERENCE_KEYS).check(
          z.refine((key) => optionKeys.includes(key), { message: "Not an offered option" }),
        ),
        otherText: z.nullable(
          z.string().check(maxLength(FOUNDER_PREFERENCE_OTHER_MAX_LENGTH)),
        ),
      }).check(
        z.refine(
          (preference) =>
            preference.option !== "other" ||
            (preference.otherText !== null && preference.otherText.trim().length > 0),
          { message: "Describe your preference" },
        ),
      ),
    ),
    savedAt: z.number(),
  });
};

/** Whether a draft written at `savedAt` is still within the thirty-minute window. */
export const isFounderDraftFresh = (savedAt: number, now: number = Date.now()): boolean =>
  now - savedAt < FOUNDER_DRAFT_TTL_MS;

// ── Public API ──

/**
 * Read the pending Founder draft. Returns `null` when nothing is stored, storage is
 * unavailable (SSR, a blocked browser context), the JSON is unreadable, the draft has expired,
 * or it fails validation against the live config. Never throws.
 */
export function readFounderDraft(
  config: FounderConfigResponse,
  storage: StorageLike | null = defaultStorage(),
  now: number = Date.now(),
): FounderDraft | null {
  if (storage === null) return null;

  let raw: string | null;
  try {
    raw = storage.getItem(FOUNDER_DRAFT_STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  const result = safeParse(draftSchema(config), parsed);
  if (!result.success) return null;

  const draft: FounderDraft = {
    cadence: result.data.cadence,
    amountCents: result.data.amountCents,
    preference: result.data.preference,
    savedAt: result.data.savedAt,
  };
  return isFounderDraftFresh(draft.savedAt, now) ? draft : null;
}

/** Write the pending Founder draft. Storage failures are swallowed: the form still holds the state. */
export function writeFounderDraft(
  input: FounderDraftInput,
  storage: StorageLike | null = defaultStorage(),
  now: number = Date.now(),
): void {
  if (storage === null) return;
  const draft: FounderDraft = { ...input, savedAt: now };
  try {
    storage.setItem(FOUNDER_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Quota exceeded or storage blocked: nothing to persist, nothing to report.
  }
}

/** Remove the pending Founder draft (after restoring it, or on logout). */
export function clearFounderDraft(storage: StorageLike | null = defaultStorage()): void {
  if (storage === null) return;
  try {
    storage.removeItem(FOUNDER_DRAFT_STORAGE_KEY);
  } catch {
    // Already gone or storage blocked.
  }
}
