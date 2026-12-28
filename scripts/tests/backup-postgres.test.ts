import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStubBin, findExecutable, runWithStubs, type StubBin } from "./helpers/stub-bin.ts";

const REPO_ROOT = join(import.meta.dir, "..", "..");
const SCRIPT = join(REPO_ROOT, "scripts", "ops", "backup-postgres.sh");
const BASH = findExecutable("bash");
const SHA256SUM = findExecutable("sha256sum");

/** The UTC stamp the stubbed `date` answers with, so every file name is predictable. */
const STAMP = "20260101T000000Z";
const ARCHIVE = "PGDMP-fake-archive\n";
const DUMP_NAME = `snc-postgres-${STAMP}.dump`;
const SIDECAR_NAME = `${DUMP_NAME}.sha256`;

const DATABASE_URL = "postgres://snc:SECRETPW@db.internal:5432/snc";

/** Stands in for `date`: logs the call, answers with the fixed stamp. */
const DATE = `echo "${STAMP}"`;
/** Stands in for `pg_dump`: writes a fake archive to `--file=…`, exits as `$STUB_PG_DUMP_EXIT` says. */
const PG_DUMP = `
for a in "$@"; do
  case "$a" in --file=*) out="\${a#--file=}" ;; esac
done
printf 'PGDMP-fake-archive\\n' > "$out"
exit "\${STUB_PG_DUMP_EXIT:-0}"
`;
/** Stands in for `pg_restore`: exits as `$STUB_PG_RESTORE_EXIT` says. */
const PG_RESTORE = `exit "\${STUB_PG_RESTORE_EXIT:-0}"`;
/**
 * Real `sha256sum`, including the happy-path `--check`. Tests can fail the write or the check
 * explicitly; neither injection weakens the ordinary verification path.
 */
const SHA256SUM_STUB = `
case "$1" in
  --check)
    if [ -n "\${STUB_SHA256_CHECK_EXIT:-}" ]; then exit "\$STUB_SHA256_CHECK_EXIT"; fi
    exec ${SHA256SUM} "$@"
    ;;
  *)
    if [ -n "\${STUB_SHA256_WRITE_EXIT:-}" ]; then exit "\$STUB_SHA256_WRITE_EXIT"; fi
    exec ${SHA256SUM} "$@"
    ;;
esac
`;

const DAY_MS = 86_400_000;

/** Writes a file and back-dates it, as a backup from an earlier run would be. */
function writeAged(path: string, ageMs: number): void {
  writeFileSync(path, "older backup");
  const when = new Date(Date.now() - ageMs);
  utimesSync(path, when, when);
}

describe("scripts/ops/backup-postgres.sh", () => {
  let stubs: StubBin;
  let root: string;
  let outputDir: string;

  /** Every external command the script runs, on an isolated PATH: the host needs no PostgreSQL. */
  async function stubToolkit(): Promise<void> {
    await stubs.stub("date", DATE);
    await stubs.stub("pg_dump", PG_DUMP);
    await stubs.stub("pg_restore", PG_RESTORE);
    await stubs.stub("sha256sum", SHA256SUM_STUB);
    for (const tool of ["find", "mkdir", "mv", "rm"]) await stubs.passthrough(tool);
  }

  function run(
    args: readonly string[],
    env: Readonly<Record<string, string>> = { DATABASE_URL },
  ): ReturnType<typeof runWithStubs> {
    return runWithStubs(BASH, [SCRIPT, ...args], { stubs, isolatedPath: true, env, cwd: root });
  }

  /** The dump and sidecar of the run, in directory order, with no stray file beside them. */
  function expectOnlyThisBackup(): void {
    expect(readdirSync(outputDir).sort()).toEqual([DUMP_NAME, SIDECAR_NAME]);
  }

  beforeEach(async () => {
    stubs = await createStubBin();
    root = mkdtempSync(join(tmpdir(), "snc-backup-postgres-"));
    outputDir = join(root, "backups");
    await stubToolkit();
  });

  afterEach(async () => {
    await stubs.remove();
    rmSync(root, { recursive: true, force: true });
  });

  it("prints its usage with --help, without a connection or any tool run", () => {
    const run = runWithStubs(BASH, [SCRIPT, "--help"], { stubs, isolatedPath: true, env: {}, cwd: root });

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("--output-dir DIR");
    expect(run.calls).toEqual([]);
  });

  it("refuses to run without DATABASE_URL or any PG* connection variable", () => {
    const result = run(["--output-dir", outputDir], {});

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("DATABASE_URL");
    expect(result.calls).toEqual([]);
    expect(existsSync(outputDir)).toBe(false);
  });

  it("requires --output-dir, so a backup never lands in an unintended directory", () => {
    const result = run([], { PGDATABASE: "snc" });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--output-dir is required");
    expect(result.calls).toEqual([]);
  });

  it("refuses a retention window shorter than one day, which would delete the backup it just made", () => {
    const result = run(["--output-dir", outputDir, "--retain-days", "0"]);

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--retain-days");
    expect(result.calls).toEqual([]);
  });

  it("rejects leading-zero retention values instead of evaluating them as octal", () => {
    for (const days of ["08", "09"]) {
      const result = run(["--output-dir", outputDir, "--retain-days", days]);

      expect(result.status).toBe(2);
      expect(result.stderr).toContain("--retain-days must be a whole number of days");
    }
    expect(stubs.calls()).toEqual([]);
  });

  it("rejects an empty --retain-days= value", () => {
    const result = run(["--output-dir", outputDir, "--retain-days="]);

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--retain-days must be a whole number of days");
    expect(result.calls).toEqual([]);
  });

  it("dumps in custom format, writes a relocatable checksum and verifies the archive", () => {
    const result = run(["--output-dir", outputDir]);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${join(outputDir, DUMP_NAME)}\n`);
    expect(result.calls).toEqual([
      "date -u +%Y%m%dT%H%M%SZ",
      `pg_dump --format=custom --dbname=${DATABASE_URL} --file=${join(outputDir, DUMP_NAME)}.partial`,
      `sha256sum -- ${DUMP_NAME}`,
      `sha256sum --check --status -- ${SIDECAR_NAME}`,
      `pg_restore --list -- ${join(outputDir, DUMP_NAME)}`,
    ]);
    expectOnlyThisBackup();

    const dump = readFileSync(join(outputDir, DUMP_NAME), "utf8");
    expect(dump).toBe(ARCHIVE);
    const digest = createHash("sha256").update(dump).digest("hex");
    // Bare file name, not a path: the pair stays verifiable after it is copied off-host.
    expect(readFileSync(join(outputDir, SIDECAR_NAME), "utf8")).toBe(`${digest}  ${DUMP_NAME}\n`);
    expect(result.stderr).toContain("verified: sha256sum --check and pg_restore --list passed");
    expect(result.stderr).toContain(`sha256: ${digest}`);
  });

  it("never prints the password, on success or in the plan", () => {
    const success = run(["--output-dir", outputDir]);
    const plan = run(["--output-dir", outputDir, "--dry-run"]);

    for (const result of [success, plan]) {
      expect(result.stdout).not.toContain("SECRETPW");
      expect(result.stderr).not.toContain("SECRETPW");
    }
    expect(plan.stderr).toContain("connection: DATABASE_URL (value hidden)");
    expect(plan.stderr).toContain("--dbname=<hidden>");
  });

  it("connects through the PG* variables without a connection string anywhere on the command line", () => {
    const result = run(["--output-dir", outputDir], {
      PGHOST: "db.internal",
      PGUSER: "snc",
      PGPASSWORD: "PGSECRET",
      PGDATABASE: "snc",
    });

    expect(result.status).toBe(0);
    expect(result.calls[1]).toBe(`pg_dump --format=custom --file=${join(outputDir, DUMP_NAME)}.partial`);
    expect(result.stderr).not.toContain("PGSECRET");
    expectOnlyThisBackup();
  });

  it("prefers DATABASE_URL over the PG* variables when both are set", () => {
    const result = run(["--output-dir", outputDir], { DATABASE_URL, PGHOST: "elsewhere" });

    expect(result.status).toBe(0);
    expect(result.calls[1]).toContain(`--dbname=${DATABASE_URL}`);
  });

  it("creates the output directory 0700 and the dump and sidecar 0600", () => {
    const result = run(["--output-dir", outputDir]);

    expect(result.status).toBe(0);
    expect(statSync(outputDir).mode & 0o777).toBe(0o700);
    expect(statSync(join(outputDir, DUMP_NAME)).mode & 0o777).toBe(0o600);
    expect(statSync(join(outputDir, SIDECAR_NAME)).mode & 0o777).toBe(0o600);
  });

  it("dry run writes nothing: no directory, no dump, no tool but date", () => {
    const result = run(["--output-dir", outputDir, "--dry-run"]);

    expect(result.status).toBe(0);
    expect(result.calls).toEqual(["date -u +%Y%m%dT%H%M%SZ"]);
    expect(existsSync(outputDir)).toBe(false);
    expect(result.stderr).toContain("dry run: nothing will be written or deleted");
    expect(result.stderr).toContain(`would write: ${join(outputDir, DUMP_NAME)}`);
    expect(result.stdout).toBe("");
  });

  it("dry run lists the files a retention window would remove and leaves them in place", () => {
    mkdirSync(outputDir);
    writeAged(join(outputDir, "snc-postgres-20250101T000000Z.dump"), 30 * DAY_MS);
    writeAged(join(outputDir, "snc-postgres-20250101T000000Z.dump.sha256"), 30 * DAY_MS);
    writeAged(join(outputDir, "unrelated.txt"), 30 * DAY_MS);

    const result = run(["--output-dir", outputDir, "--dry-run", "--retain-days", "7"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toContain("would remove (older than 7 day(s)):");
    expect(result.stderr).toContain("snc-postgres-20250101T000000Z.dump.sha256");
    expect(result.stderr).not.toContain("unrelated.txt");
    expect(readdirSync(outputDir)).toHaveLength(3);
  });

  it("a failed dump leaves no file behind", () => {
    const result = run(["--output-dir", outputDir], { DATABASE_URL, STUB_PG_DUMP_EXIT: "1" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pg_dump failed; no backup was written");
    expect(readdirSync(outputDir)).toEqual([]);
    expect(result.stdout).toBe("");
  });

  it("deletes the dump and partial sidecar when the checksum cannot be written", () => {
    const result = run(["--output-dir", outputDir], { DATABASE_URL, STUB_SHA256_WRITE_EXIT: "1" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("checksum sidecar could not be written");
    expect(result.stderr).toContain("removed the unverified dump");
    expect(readdirSync(outputDir)).toEqual([]);
    expect(result.stdout).toBe("");
  });

  it("deletes the dump whose checksum does not verify", () => {
    const result = run(["--output-dir", outputDir], { DATABASE_URL, STUB_SHA256_CHECK_EXIT: "1" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("checksum verification failed");
    expect(result.stderr).toContain("removed the unverified dump");
    expect(readdirSync(outputDir)).toEqual([]);
  });

  it("deletes an archive that pg_restore --list cannot read", () => {
    const result = run(["--output-dir", outputDir], { DATABASE_URL, STUB_PG_RESTORE_EXIT: "1" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pg_restore --list could not read the archive");
    expect(readdirSync(outputDir)).toEqual([]);
  });

  it("prunes dumps older than the retention window, sidecars with them, and keeps the rest", () => {
    mkdirSync(outputDir);
    const oldDump = join(outputDir, "snc-postgres-20250101T000000Z.dump");
    const oldSidecar = `${oldDump}.sha256`;
    writeAged(oldDump, 30 * DAY_MS);
    writeAged(oldSidecar, 30 * DAY_MS);
    const recentDump = join(outputDir, "snc-postgres-20251231T000000Z.dump");
    writeAged(recentDump, DAY_MS);
    writeAged(`${recentDump}.sha256`, DAY_MS);
    const unrelated = join(outputDir, "notes.txt");
    writeAged(unrelated, 365 * DAY_MS);

    const result = run(["--output-dir", outputDir, "--retain-days", "7"]);

    expect(result.status).toBe(0);
    expect(existsSync(oldDump)).toBe(false);
    expect(existsSync(oldSidecar)).toBe(false);
    expect(existsSync(recentDump)).toBe(true);
    expect(existsSync(unrelated)).toBe(true);
    expect(readdirSync(outputDir).sort()).toEqual(
      [DUMP_NAME, SIDECAR_NAME, "notes.txt", "snc-postgres-20251231T000000Z.dump", "snc-postgres-20251231T000000Z.dump.sha256"].sort(),
    );
    expect(result.stderr).toContain("pruned 2 file(s) older than 7 day(s)");
  });

  it("keeps every earlier backup when no retention window is given", () => {
    mkdirSync(outputDir);
    const oldDump = join(outputDir, "snc-postgres-20250101T000000Z.dump");
    writeAged(oldDump, 365 * DAY_MS);

    const result = run(["--output-dir", outputDir]);

    expect(result.status).toBe(0);
    expect(existsSync(oldDump)).toBe(true);
    expect(result.stderr).not.toContain("pruned");
  });
});
