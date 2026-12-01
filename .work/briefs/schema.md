# Schema brief (`schema` surface)

Applies to `apps/api/src/db/schema/` and `apps/api/drizzle/`. Read with the base brief.

## One domain, one file

- Each domain has exactly one `*.schema.ts` file holding its Drizzle tables, relations, inferred
  types and related constants together. Never split a domain into types / relations / constants
  files. A file above roughly 300 lines signals two sub-domains, not a reason to split by
  concern. The suffix is enforced at `platform-lint` (`structural-conventions`).
- Cross-boundary types are inferred from the table (`typeof table.$inferSelect`) or defined once
  in `@snc/shared`, where each domain has exactly one `{domain}.ts` holding its Zod schemas,
  inferred types and constants together; never a hand-written interface that mirrors a table.

## Migrations are generated, never written

1. Edit the schema files.
2. `bun run --filter @snc/api db:generate`
3. `bun run --filter @snc/api db:migrate`

- Never hand-write migration SQL, `_journal.json` entries or snapshot JSON. `drizzle-kit generate`
  produces the SQL with the right statement breakpoints, a real `Date.now()` journal timestamp and
  the snapshot the next diff depends on. Hand-written entries have produced fabricated timestamps,
  out-of-order migrations that were silently skipped, and descriptive filenames where
  drizzle-kit's random two-word names belong.
- For triggers, backfills or DDL drizzle-kit cannot derive:
  `bun run --filter @snc/api db:generate --custom`, then fill in the blank `.sql` file, which
  already carries a proper journal entry and snapshot.
- One migration per logical schema change; never bundle unrelated changes.
- `bash apps/api/scripts/validate-migrations.sh` is the `migrations` check. It fails on missing
  snapshots, round (fabricated) timestamps and uppercase or over-descriptive names.

## Safety on live tables

- Expand, migrate, contract: add the new column or table first (nullable or defaulted), ship the
  code that writes both shapes, backfill, and only then drop the old shape in a later migration. A
  destructive rename or drop in the same migration as the code that depends on it breaks rolling
  deploys.
- Add a constraint only when existing rows satisfy it, or backfill first in the same `--custom`
  migration before the `ALTER`.
- Mirror "exactly one source" style invariants through all three layers: shared Zod `refine`,
  service union, DB `CHECK` constraint (`exactly-one-source-contract`).
- Schema items run the `migrations` and `integration` checks before closing.
