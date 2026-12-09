import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { accessSync, constants, readFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/**
 * Test double for the commands a shell script runs. Every stub is a tiny
 * `/bin/sh` program that appends `<command> <args>` to one shared log and then
 * runs the body the test gave it, so a test can assert that a script called a
 * command, and with which arguments, without touching the real tool.
 */
export interface StubBin {
  /** Directory holding the stub executables; put it first on `PATH`. */
  readonly dir: string;
  /** File the stubs append their invocations to. */
  readonly log: string;
  /** Adds `command`: it logs its arguments, then runs `body` (default: exit 0). */
  stub(command: string, body?: string): Promise<void>;
  /** Exposes the real `command` from the host `PATH` inside `dir` (for `isolatedPath` runs). */
  passthrough(command: string): Promise<void>;
  /** Every logged invocation so far, oldest first. */
  calls(): string[];
  /** Removes the stub directory and its log. */
  remove(): Promise<void>;
}

/** Result of running a command with a stub directory first on `PATH`. */
export interface StubRun {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  /** Invocations the stubs logged while the command ran, oldest first. */
  readonly calls: readonly string[];
}

/** Options for {@link runWithStubs}. */
export interface RunWithStubsOptions {
  readonly stubs: StubBin;
  /** Environment for the command; `PATH` and `STUB_LOG` are set on top of it. */
  readonly env?: Readonly<Record<string, string>>;
  readonly cwd?: string;
  /** When true, `PATH` contains only `stubs.dir` so host binaries cannot leak into tests. */
  readonly isolatedPath?: boolean;
}

/** First executable called `name` on the current `PATH`; resolve it before a stub shadows it. */
export function findExecutable(name: string): string {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (dir === "") continue;
    const candidate = join(dir, name);
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Not in this directory; keep looking.
    }
  }
  throw new Error(`No executable "${name}" on PATH; these tests need it.`);
}

/** Creates an empty stub directory and log in the OS temp directory. */
export async function createStubBin(): Promise<StubBin> {
  const root = await mkdtemp(join(tmpdir(), "snc-stub-bin-"));
  const dir = join(root, "bin");
  const log = join(root, "calls.log");
  await mkdir(dir);
  await writeFile(log, "");

  const calls = (): string[] => readCalls(log);

  return {
    dir,
    log,
    calls,
    remove: () => rm(root, { recursive: true, force: true }),
    async stub(command, body = ""): Promise<void> {
      const file = join(dir, command);
      await writeFile(file, `#!/bin/sh\necho "${command} $*" >> "$STUB_LOG"\n${body}\nexit 0\n`);
      await chmod(file, 0o755);
    },
    async passthrough(command): Promise<void> {
      await symlink(findExecutable(command), join(dir, command));
    },
  };
}

/**
 * Runs `command` with the stub directory first on `PATH` (stubs win, everything
 * else still resolves) and returns its output together with every invocation
 * the stubs logged.
 */
export function runWithStubs(
  command: string,
  args: readonly string[],
  options: RunWithStubsOptions,
): StubRun {
  const { stubs } = options;
  const result: SpawnSyncReturns<string> = spawnSync(command, args, {
    cwd: options.cwd,
    encoding: "utf8",
    env: {
      ...options.env,
      PATH: options.isolatedPath ? stubs.dir : `${stubs.dir}${delimiter}${process.env.PATH ?? ""}`,
      STUB_LOG: stubs.log,
    },
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    calls: readCalls(stubs.log),
  };
}

/** One entry per logged invocation: the log is `<command> <args>\n` per call. */
function readCalls(log: string): string[] {
  let text: string;
  try {
    text = readFileSync(log, "utf8");
  } catch {
    return [];
  }
  return text === "" ? [] : text.replace(/\n$/, "").split("\n");
}
