import { ValidationError } from "@snc/shared";

import { sql } from "../db/connection.js";
import {
  parseSimulcastKeyBackfillArgs,
  runSimulcastKeyBackfill,
  simulcastKeyBackfillExitCode,
} from "../services/simulcast-key-backfill.js";

const USAGE =
  "Usage: bun run --filter @snc/api db:encrypt-simulcast-keys -- [--apply | --check]";

/**
 * Lines printed for a failed run. An argument error is quoted with the usage line.
 * Any other error is named by class only: a database driver error quotes the
 * statement's parameters, and those carry stored stream keys.
 */
const failureLines = (cause: unknown): readonly string[] =>
  cause instanceof ValidationError
    ? [cause.message, USAGE]
    : [
        `Simulcast key maintenance failed (${cause instanceof Error ? cause.name : "non-error"}); ` +
          "the error text is withheld because driver errors can echo stored values.",
      ];

try {
  const mode = parseSimulcastKeyBackfillArgs(process.argv.slice(2));
  const summary = await runSimulcastKeyBackfill(mode);
  console.log(JSON.stringify({ mode, ...summary }));
  process.exitCode = simulcastKeyBackfillExitCode(mode, summary);
} catch (cause) {
  for (const line of failureLines(cause)) console.error(line);
  process.exitCode = 1;
} finally {
  await sql.end();
}
