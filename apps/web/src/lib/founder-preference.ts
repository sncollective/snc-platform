import { z, maxLength, safeParse } from "zod/mini";

import type {
  FounderPreference,
  FounderPreferenceKey,
  FounderPreferenceRead,
} from "@snc/shared";
import { FOUNDER_PREFERENCE_KEYS, FOUNDER_PREFERENCE_OTHER_MAX_LENGTH } from "@snc/shared";

// ── Public Constants ──

export const FOUNDER_PREFERENCE_OTHER_REQUIRED = "Tell us what you would like to see.";

// ── Public Types ──

export type FounderPreferenceValidation =
  | { readonly ok: true; readonly preference: FounderPreference | null }
  | { readonly ok: false; readonly message: string };

// ── Public API ──

/**
 * Narrow a config option key to the write-time preference key union. The config endpoint serves
 * the shared option list, so its keys always match; the guard exists because that response is
 * typed with open string keys.
 */
export const isFounderPreferenceKey = (key: string): key is FounderPreferenceKey =>
  (FOUNDER_PREFERENCE_KEYS as readonly string[]).includes(key);

/**
 * A stored preference in the shape the write endpoint accepts, or `null` when none is stored or
 * the stored key is no longer offered (the read shape keeps it readable, the picker cannot
 * show it). `otherText` is kept only for the `other` option, as the write schema normalises it.
 */
export function toFounderPreferenceWrite(
  stored: FounderPreferenceRead | null,
): FounderPreference | null {
  if (stored === null || !stored.isListed || !isFounderPreferenceKey(stored.option)) return null;
  return {
    option: stored.option,
    otherText: stored.option === "other" ? stored.otherText : null,
  };
}

/**
 * Validate a picker value before it is sent: `null` (nothing chosen) and any listed option are
 * accepted as they are; the `other` option needs non-empty text, trimmed, within the shared cap.
 */
export function validateFounderPreference(
  preference: FounderPreference | null,
): FounderPreferenceValidation {
  const schema = z.nullable(
    z.object({
      option: z.string(),
      otherText: z.nullable(z.string().check(maxLength(FOUNDER_PREFERENCE_OTHER_MAX_LENGTH))),
    }).check(
      z.refine(
        (candidate) =>
          candidate.option !== "other" ||
          (candidate.otherText !== null && candidate.otherText.trim().length > 0),
        { message: FOUNDER_PREFERENCE_OTHER_REQUIRED },
      ),
    ),
  );
  if (safeParse(schema, preference).success) return { ok: true, preference };
  return { ok: false, message: FOUNDER_PREFERENCE_OTHER_REQUIRED };
}
