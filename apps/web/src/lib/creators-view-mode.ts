export type CreatorsViewMode = "grid" | "list";

export const CREATORS_VIEW_MODE_COOKIE = "snc-creators-view-mode";

/**
 * Resolve the creators list view mode from a Cookie request header.
 * Only an exact cookie-name match with the exact value `list` selects list
 * view; missing, malformed, and all other values safely fall back to grid.
 */
export function parseCreatorsViewModeCookie(
  cookieHeader: string | undefined,
): CreatorsViewMode {
  if (!cookieHeader) return "grid";

  for (const pair of cookieHeader.split(";")) {
    const separatorIndex = pair.indexOf("=");
    if (separatorIndex === -1) continue;

    const name = pair.slice(0, separatorIndex).trim();
    if (name !== CREATORS_VIEW_MODE_COOKIE) continue;

    const value = pair.slice(separatorIndex + 1).trim();
    return value === "list" ? "list" : "grid";
  }

  return "grid";
}

/**
 * Serialize a creators view-mode preference as a persistent, site-wide cookie.
 */
export function serializeCreatorsViewModeCookie(
  mode: CreatorsViewMode,
): string {
  return `${CREATORS_VIEW_MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
}
