import {
  APPEARANCE_STORAGE_KEY,
  appearanceController,
} from "./appearance/appearance-controller.js";
import { clearFounderDraft } from "./founder-draft.js";

/**
 * Restore the system appearance, remove its persisted override, and clear the pending Founder
 * draft. Applying the system preference before removing the key updates the live controller even
 * though same-tab storage removals emit no storage event. Browser storage failures propagate so
 * the caller can report that the reset did not complete.
 */
export function resetLocalPreferences(): void {
  appearanceController.applyPreference("system", "local");
  window.localStorage.removeItem(APPEARANCE_STORAGE_KEY);
  clearFounderDraft();
}
