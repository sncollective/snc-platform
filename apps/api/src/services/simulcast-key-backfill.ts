import { and, asc, eq, gt, inArray } from "drizzle-orm";

import { ValidationError } from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { simulcastDestinations } from "../db/schema/streaming.schema.js";
import {
  encryptSimulcastStreamKey,
  isLegacySimulcastStreamKey,
  readStoredSimulcastStreamKey,
} from "../lib/simulcast-crypto.js";
import type { SimulcastEncryptionKeySource } from "../lib/simulcast-crypto.js";

const BATCH_SIZE = 100;
const MAX_CONFLICT_RETRIES = 3;

const credentialColumns = {
  id: simulcastDestinations.id,
  streamKey: simulcastDestinations.streamKey,
};

type DestinationCredentialRow = Pick<
  typeof simulcastDestinations.$inferSelect,
  "id" | "streamKey"
>;

/** What became of a legacy row during apply. */
type ApplyOutcome = "encrypted" | "already-valid" | "unreadable" | "gone" | "conflict";

export type SimulcastKeyBackfillMode = "dry-run" | "apply" | "check";

export interface SimulcastKeyBackfillOptions {
  /** Key source for the envelopes; defaults to the running configuration. */
  readonly keySource?: SimulcastEncryptionKeySource;
  /**
   * Restrict the run to these destinations. Omit it to cover every row, which is what
   * the maintenance command does; a narrower run lets a caller leave the rest of a
   * shared database untouched.
   */
  readonly destinationIds?: readonly string[];
}

export interface SimulcastKeyBackfillSummary {
  /** Rows left as legacy plaintext when the run finished; conflicts are counted separately. */
  readonly legacy: number;
  /** Rows whose stored value is an authenticated envelope. */
  readonly valid: number;
  /** Rows whose stored value is not recognized legacy plaintext and cannot be read. */
  readonly unreadable: number;
  /** Rows this run encrypted. Always zero outside apply. */
  readonly encrypted: number;
  /** Rows left unencrypted because the conflict retry bound was exhausted. Always zero outside apply. */
  readonly conflicts: number;
  readonly unreadableIds: readonly string[];
  readonly conflictIds: readonly string[];
}

const addUnique = (values: string[], value: string): void => {
  if (!values.includes(value)) values.push(value);
};

/**
 * Parse maintenance-command arguments. Only a bare dry run, `--apply`, or
 * `--check` is accepted; all other input fails before database work begins.
 *
 * @throws ValidationError, carrying the usage line, for an unknown flag, a
 * positional argument, or more than one mode flag.
 */
export const parseSimulcastKeyBackfillArgs = (
  args: readonly string[],
): SimulcastKeyBackfillMode => {
  if (args.length === 0) return "dry-run";
  if (args.length === 1 && args[0] === "--apply") return "apply";
  if (args.length === 1 && args[0] === "--check") return "check";
  throw new ValidationError("Usage: db:encrypt-simulcast-keys [--apply | --check]");
};

/**
 * Inspect every simulcast credential in bounded, id-ordered batches and report counts
 * and ids only, never a stored value.
 *
 * Dry run and check only classify rows: legacy plaintext, an authenticated envelope,
 * or an unreadable value. Apply additionally encrypts each legacy row in place with its
 * own id as associated data, under an optimistic predicate on the value that was read.
 * A missed update means a concurrent writer: the row is re-read, and while it is still
 * legacy the update is retried against the newly read value, at most three times, before
 * the row is reported as a conflict. A row that became an authenticated envelope is left
 * alone; one that became unreadable is reported. Already valid envelopes are
 * authenticated and never rewritten, so a repeated apply changes nothing.
 *
 * Nothing is written outside apply, and no row is rewritten without its predicate.
 *
 * @throws AppError when the configured encryption key is invalid, and whatever the
 * database throws.
 */
export const runSimulcastKeyBackfill = async (
  mode: SimulcastKeyBackfillMode,
  options: SimulcastKeyBackfillOptions = {},
): Promise<SimulcastKeyBackfillSummary> => {
  const source = options.keySource ?? config;
  const { destinationIds } = options;
  let legacy = 0;
  let valid = 0;
  let encrypted = 0;
  let conflicts = 0;
  const unreadableIds: string[] = [];
  const conflictIds: string[] = [];
  let cursor = "";

  const applyLegacyRow = async (initial: DestinationCredentialRow): Promise<ApplyOutcome> => {
    let current = initial;

    for (let attempt = 0; attempt <= MAX_CONFLICT_RETRIES; attempt += 1) {
      const envelope = encryptSimulcastStreamKey(current.streamKey, current.id, source);
      const [updated] = await db
        .update(simulcastDestinations)
        .set({ streamKey: envelope, updatedAt: new Date() })
        .where(and(
          eq(simulcastDestinations.id, current.id),
          eq(simulcastDestinations.streamKey, current.streamKey),
        ))
        .returning({ id: simulcastDestinations.id });

      if (updated) return "encrypted";
      // The first attempt plus three retries: a fourth miss is reported, never retried.
      if (attempt === MAX_CONFLICT_RETRIES) break;

      const [reread] = await db
        .select(credentialColumns)
        .from(simulcastDestinations)
        .where(eq(simulcastDestinations.id, current.id))
        .limit(1);
      if (!reread) return "gone";

      if (!isLegacySimulcastStreamKey(reread.streamKey)) {
        const stored = readStoredSimulcastStreamKey(reread.streamKey, reread.id, source);
        return stored.ok ? "already-valid" : "unreadable";
      }
      current = reread;
    }

    return "conflict";
  };

  while (true) {
    const rows = await db
      .select(credentialColumns)
      .from(simulcastDestinations)
      .where(
        destinationIds === undefined
          ? gt(simulcastDestinations.id, cursor)
          : and(gt(simulcastDestinations.id, cursor), inArray(simulcastDestinations.id, [...destinationIds])),
      )
      .orderBy(asc(simulcastDestinations.id))
      .limit(BATCH_SIZE);
    if (rows.length === 0) break;

    for (const row of rows) {
      if (!isLegacySimulcastStreamKey(row.streamKey)) {
        const stored = readStoredSimulcastStreamKey(row.streamKey, row.id, source);
        if (stored.ok) {
          valid += 1;
        } else {
          addUnique(unreadableIds, row.id);
        }
        continue;
      }

      if (mode !== "apply") {
        legacy += 1;
        continue;
      }

      switch (await applyLegacyRow(row)) {
        case "encrypted":
          encrypted += 1;
          break;
        case "already-valid":
          valid += 1;
          break;
        case "unreadable":
          addUnique(unreadableIds, row.id);
          break;
        case "gone":
          break;
        case "conflict":
          conflicts += 1;
          addUnique(conflictIds, row.id);
          break;
      }
    }

    const lastId = rows.at(-1)?.id;
    if (lastId === undefined || rows.length < BATCH_SIZE) break;
    cursor = lastId;
  }

  return {
    legacy,
    valid,
    unreadable: unreadableIds.length,
    encrypted,
    conflicts,
    unreadableIds,
    conflictIds,
  };
};

/**
 * The exit status the maintenance command reports for a finished run: zero only when
 * no row is unreadable or in conflict and, for check, when no legacy row remains.
 */
export const simulcastKeyBackfillExitCode = (
  mode: SimulcastKeyBackfillMode,
  summary: SimulcastKeyBackfillSummary,
): 0 | 1 =>
  summary.unreadable > 0 || summary.conflicts > 0 || (mode === "check" && summary.legacy > 0)
    ? 1
    : 0;
