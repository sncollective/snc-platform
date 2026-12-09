import type { ManageLoaderData } from "../manage.js";

// ── Types ──

/** What a page in the manage console loads for its own metadata. */
export interface ManageSectionLoaderData {
  /** Display name of the creator whose console is on screen; empty when the layout resolved none. */
  readonly creatorName: string;
}

interface ManageSectionLoaderContext {
  readonly parentMatchPromise: Promise<{ readonly loaderData?: ManageLoaderData }>;
}

interface ManageSectionHeadContext {
  readonly loaderData?: ManageSectionLoaderData;
}

type HeadMetaTag =
  | { readonly title: string }
  | { readonly name: "description"; readonly content: string }
  | {
      readonly property: "og:title" | "og:description" | "og:type";
      readonly content: string;
    };

interface ManageSectionHead {
  readonly meta: HeadMetaTag[];
}

export interface ManageSectionHeadOptions {
  /** Word that leads the page title and names the section in the manage sidebar. */
  readonly section: string;
  /** One sentence describing what the section lets the team do for a creator. */
  readonly description: (creatorName: string) => string;
}

// ── Constants ──

/** Subject of the description when no creator name has loaded. */
const UNRESOLVED_CREATOR = "the creator";

// ── Public API ──

/**
 * `loader` for a page in a creator's manage console: the creator's display name, read from the
 * manage layout's loader. A route's `head()` cannot read another match's `loaderData` (the
 * matches it receives are stale on first load), so each section page loads the one field its
 * title needs.
 */
export async function manageSectionLoader(
  ctx: ManageSectionLoaderContext,
): Promise<ManageSectionLoaderData> {
  const parent = await ctx.parentMatchPromise;
  return { creatorName: parent.loaderData?.creator.displayName ?? "" };
}

/**
 * `head()` for a page in a creator's manage console, paired with `manageSectionLoader`. The
 * title leads with the section and names the creator, which keeps tabs for different creators
 * apart. Without a creator name (`head` can run before the loader resolves) the title is
 * `<section> — S/NC` and the description says "the creator".
 */
export function manageSectionHead(
  options: ManageSectionHeadOptions,
): (ctx: ManageSectionHeadContext) => ManageSectionHead {
  const { section, description } = options;
  return ({ loaderData }) => {
    const creatorName = loaderData?.creatorName;
    const title = creatorName
      ? `${section} — ${creatorName} — S/NC`
      : `${section} — S/NC`;
    const content = description(creatorName || UNRESOLVED_CREATOR);
    return {
      meta: [
        { title },
        { name: "description", content },
        { property: "og:title", content: title },
        { property: "og:description", content },
        // Restated because the public profile route above the console types its pages `profile`.
        { property: "og:type", content: "website" },
      ],
    };
  };
}
