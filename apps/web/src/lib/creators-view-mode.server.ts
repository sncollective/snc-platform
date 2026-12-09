import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

import {
  parseCreatorsViewModeCookie,
  type CreatorsViewMode,
} from "./creators-view-mode.js";

/**
 * Read the creators view mode from the incoming SSR request cookie. The
 * server function also runs through RPC during client navigation, where the
 * browser supplies its cookies to that request. Outside a request context it
 * safely falls back to grid.
 */
export const getCreatorsViewModeServer = createServerFn({ method: "GET" })
  .handler(async (): Promise<CreatorsViewMode> => {
    try {
      return parseCreatorsViewModeCookie(getRequestHeader("cookie"));
    } catch {
      return "grid";
    }
  });
