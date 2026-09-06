import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";

export interface ProcessResult {
  command: string[];
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: string | null;
  elapsedMs: number;
  timedOut: boolean;
  peakRssBytes: number | null;
  spawnError?: string;
}

const MAX_OUTPUT_BYTES = 64 * 1024;

function appendBounded(current: string, chunk: Buffer | string): string {
  const next = current + chunk.toString();
  return Buffer.byteLength(next) <= MAX_OUTPUT_BYTES
    ? next
    : next.slice(0, MAX_OUTPUT_BYTES) + "\n[output truncated]";
}

export function parseJsonLine(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch (error) {
    throw new Error(`Malformed worker output: ${line.slice(0, 240)}`, { cause: error });
  }
}

export function terminateOwnedProcess(child: ChildProcess, signal: NodeJS.Signals = "SIGTERM"): void {
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // The child exited between the two termination attempts.
    }
  }
}

export function reapOwnedProcess(child: ChildProcess): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve({ exitCode: child.exitCode, signal: child.signalCode });
    else child.once("close", (exitCode, signal) => resolve({ exitCode, signal }));
  });
}

export async function terminateAndReapOwnedProcess(child: ChildProcess, graceMs = 250): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> {
  terminateOwnedProcess(child);
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  const graceExpired = new Promise<null>((resolve) => {
    graceTimer = setTimeout(() => resolve(null), graceMs);
    graceTimer.unref();
  });
  const reaped = await Promise.race([reapOwnedProcess(child), graceExpired]);
  if (graceTimer) clearTimeout(graceTimer);
  if (reaped) return reaped;
  terminateOwnedProcess(child, "SIGKILL");
  return reapOwnedProcess(child);
}

async function readRss(pid: number | undefined): Promise<number | null> {
  if (!pid || process.platform === "win32") return null;
  try {
    const status = await readFile(`/proc/${pid}/status`, "utf8");
    const match = status.match(/^VmRSS:\s+(\d+)\s+kB$/m);
    return match?.[1] ? Number(match[1]) * 1024 : null;
  } catch {
    return null;
  }
}

export function runBounded(command: string, args: string[], options: { cwd: string; timeoutMs: number; env?: NodeJS.ProcessEnv }): Promise<ProcessResult> {
  const fullCommand = [command, ...args];
  const started = performance.now();
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  let timedOut = false;
  let peakRssBytes: number | null = null;
  let spawnError: string | undefined;
  const poll = setInterval(() => {
    void readRss(child.pid).then((rss) => {
      if (rss !== null && (peakRssBytes === null || rss > peakRssBytes)) peakRssBytes = rss;
    });
  }, 20);
  const timeout = setTimeout(() => {
    timedOut = true;
    terminateOwnedProcess(child);
    setTimeout(() => terminateOwnedProcess(child, "SIGKILL"), 250).unref();
  }, options.timeoutMs);

  child.stdout?.on("data", (chunk: Buffer) => { stdout = appendBounded(stdout, chunk); });
  child.stderr?.on("data", (chunk: Buffer) => { stderr = appendBounded(stderr, chunk); });

  return new Promise((resolve) => {
    child.once("error", (error) => {
      spawnError = error instanceof Error ? error.message : String(error);
      stderr = appendBounded(stderr, spawnError);
    });
    child.once("close", (exitCode, signal) => {
      clearTimeout(timeout);
      clearInterval(poll);
      resolve({
        command: fullCommand,
        stdout,
        stderr,
        exitCode,
        signal,
        elapsedMs: Math.round((performance.now() - started) * 100) / 100,
        timedOut,
        peakRssBytes,
        ...(spawnError ? { spawnError } : {}),
      });
    });
  });
}

export function diagnosticsFromProcess(result: ProcessResult): string[] {
  return [
    ...result.stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    ...result.stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => /error|warning|diagnostic/i.test(line)),
    ...(result.timedOut ? [`child exceeded ${result.elapsedMs.toFixed(0)}ms deadline`] : []),
  ].slice(0, 40);
}
