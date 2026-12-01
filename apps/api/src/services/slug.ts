import { and, eq, like, ne } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import { ConflictError } from "@snc/shared";

import { db } from "../db/connection.js";

const MAX_SLUG_ATTEMPTS = 100;

// ── Public Helpers ──

/** Convert a display name to a URL-safe kebab-case slug, truncated to maxLength. */
export const toSlug = (name: string, maxLength = 80): string =>
  name
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, maxLength);

/**
 * Generate a collision-safe slug by querying the DB for existing matches and appending a numeric suffix if needed.
 *
 * If the base slug produced from `name` is fewer than 3 characters, falls back to
 * `{fallbackPrefix}-{8-char UUID}` to guarantee a usable slug for very short names.
 *
 * Collision detection fetches slugs sharing the prefix used by the base and all numbered
 * candidates, then tries `-2`, `-3`, … through `-100`, truncating the base as needed to
 * keep every candidate within `maxLength`. Results are scoped to an optional
 * `(scopeColumn, scopeValue)` pair — for example, scoping slugs per-creator so the same
 * slug may be reused across different scopes. Pass `excludeId` + `idColumn` to allow the
 * current row's own slug to be reused during updates.
 *
 * @throws {ConflictError} If the base and all 99 numbered candidates are already taken.
 */
export const generateUniqueSlug = async (
  name: string,
  options: Readonly<{
    table: PgTable;
    slugColumn: PgColumn;
    scopeColumn?: PgColumn;
    scopeValue?: string;
    excludeId?: string;
    idColumn?: PgColumn;
    maxLength?: number;
    fallbackPrefix?: string;
  }>,
): Promise<string> => {
  const maxLength = options.maxLength ?? 80;
  const fallbackPrefix = options.fallbackPrefix ?? "item";
  const base = toSlug(name, maxLength);

  if (base.length < 3) {
    const { randomUUID } = await import("node:crypto");
    return `${fallbackPrefix}-${randomUUID().slice(0, 8)}`;
  }

  const longestSuffix = `-${MAX_SLUG_ATTEMPTS}`;
  const collisionPrefix = base.slice(0, Math.max(0, maxLength - longestSuffix.length));
  const conditions = [like(options.slugColumn, `${collisionPrefix}%`)];
  if (options.scopeColumn && options.scopeValue) {
    conditions.push(eq(options.scopeColumn, options.scopeValue));
  }
  if (options.excludeId && options.idColumn) {
    conditions.push(ne(options.idColumn, options.excludeId));
  }

  const existing = await db
    .select({ slug: options.slugColumn })
    .from(options.table)
    .where(and(...conditions));

  const taken = new Set(existing.map((r) => r.slug as string));
  if (!taken.has(base)) return base;

  for (let i = 2; i <= MAX_SLUG_ATTEMPTS; i++) {
    const suffix = `-${i}`;
    if (suffix.length >= maxLength) break;

    const candidate = `${base.slice(0, maxLength - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }

  throw new ConflictError(`Unable to generate a unique slug after ${MAX_SLUG_ATTEMPTS} candidates`);
};
