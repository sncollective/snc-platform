import type { FeatureFlag, Role, CreatorPermission } from "@snc/shared";

// ── Public Types ──

export interface ContextNavItem {
  readonly to: string;
  readonly label: string;
  readonly role?: Role;
  readonly creatorPermission?: CreatorPermission;
  readonly featureFlag?: FeatureFlag;
}

export interface ContextNavConfig {
  readonly label: string;
  readonly basePath: string;
  /** Optional alternate base paths (e.g. creator UUID alongside handle) for active-item matching. */
  readonly alternateBasePaths?: readonly string[];
  readonly backTo: string;
  readonly backLabel: string;
  readonly items: readonly ContextNavItem[];
}

// ── Admin Context ──

/** Admin context sidebar nav config. */
export const ADMIN_NAV: ContextNavConfig = {
  label: "Admin",
  basePath: "/admin",
  backTo: "/",
  backLabel: "Back to site",
  items: [
    { to: "", label: "Users" },
    { to: "/playout", label: "Playout" },
    { to: "/simulcast", label: "Simulcast" },
    { to: "/creators", label: "Creators" },
    { to: "/founders", label: "Founders" },
    { to: "/mailing-list", label: "Mailing List" },
  ],
};

// ── Co-op Governance Context ──

/** Co-op governance context sidebar nav config. */
export const GOVERNANCE_NAV: ContextNavConfig = {
  label: "Co-op",
  basePath: "/governance",
  backTo: "/",
  backLabel: "Back to site",
  items: [
    { to: "/calendar", label: "Calendar" },
    { to: "/projects", label: "Projects" },
  ],
};
