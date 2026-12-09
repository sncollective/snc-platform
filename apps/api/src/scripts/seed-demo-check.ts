import { and, eq, inArray } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { creatorProfiles } from "../db/schema/creator.schema.js";
import { users, userRoles } from "../db/schema/user.schema.js";

const DEMO_ADMIN_EMAILS = ["admin@snc.demo", "maya@snc.demo"] as const;
const DEMO_CREATOR_HANDLES = ["maya-chen", "jordan-ellis", "sam-okafor"] as const;

/**
 * Check the required demo admin roles and creator profiles, logging any missing
 * rows. Database errors propagate to the caller.
 *
 * @returns A process exit code: 0 when all rows are present, otherwise 1.
 */
export const runDemoSeedCheck = async (
  db: PostgresJsDatabase,
): Promise<number> => {
  const [adminRows, creatorRows] = await Promise.all([
    db
      .select({ email: users.email })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .where(
        and(
          inArray(users.email, DEMO_ADMIN_EMAILS),
          eq(userRoles.role, "admin"),
        ),
      ),
    db
      .select({ handle: creatorProfiles.handle })
      .from(creatorProfiles)
      .where(inArray(creatorProfiles.handle, DEMO_CREATOR_HANDLES)),
  ]);

  const adminEmails = new Set(adminRows.map((row) => row.email));
  const creatorHandles = new Set(creatorRows.map((row) => row.handle));

  const problems = [
    ...DEMO_ADMIN_EMAILS.filter((email) => !adminEmails.has(email)).map(
      (email) => `Missing admin role for ${email}`,
    ),
    ...DEMO_CREATOR_HANDLES.filter((handle) => !creatorHandles.has(handle)).map(
      (handle) => `Missing demo creator ${handle}`,
    ),
  ];

  if (problems.length > 0) {
    console.error("Demo seed check failed:");
    for (const problem of problems) console.error(`  - ${problem}`);
    return 1;
  }

  console.log(
    "Demo seed check passed. Admin roles and creator profiles are present.",
  );
  return 0;
};
