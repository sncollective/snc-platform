import { spawn, type ChildProcess } from "node:child_process";
import { parseJsonLine, terminateOwnedProcess } from "./process.ts";
import type { CancellationObservation } from "./types.ts";

const MAX_OUTPUT_BYTES = 64 * 1024;

function bunRuntime(): string {
  return process.env.BUN_BIN ?? (typeof Bun !== "undefined" ? process.execPath : "bun");
}

function bounded(current: string, chunk: string): string {
  const next = current + chunk;
  return next.length <= MAX_OUTPUT_BYTES ? next : next.slice(0, MAX_OUTPUT_BYTES) + "\n[output truncated]";
}

function reap(child: ChildProcess): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve({ exitCode: child.exitCode, signal: child.signalCode });
    else child.once("close", (exitCode, signal) => resolve({ exitCode, signal }));
  });
}

export async function runCancellationProbe(options: { packageRoot: string; workerPath: string; wasmPath: string; fontPaths: string[] }): Promise<CancellationObservation> {
  const deadlineMs = 300;
  const started = performance.now();
  const child = spawn(bunRuntime(), ["--no-env-file", "run", options.workerPath], {
    cwd: options.packageRoot,
    detached: process.platform !== "win32",
    env: {
      ...process.env,
      SNC_TYPST_WORKER_WASM: options.wasmPath,
      SNC_TYPST_WORKER_FONTS: JSON.stringify(options.fontPaths),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");
  let stdout = "";
  let stderr = "";
  let readyMs: number | null = null;
  let compileStartMs: number | null = null;
  let compileCompleteMs: number | null = null;
  let engineVersion: string | null = null;
  let heartbeatBefore = 0;
  let heartbeatDuring = 0;
  let malformed = false;
  let fatal: string | null = null;
  let deadlineReached = false;
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
  let killStartedMs: number | null = null;

  const stopAtDeadline = () => {
    deadlineReached = true;
    killStartedMs = Math.round(performance.now() - started);
    terminateOwnedProcess(child);
    setTimeout(() => terminateOwnedProcess(child, "SIGKILL"), 250).unref();
  };
  const abortOnProtocolFailure = () => {
    terminateOwnedProcess(child);
    setTimeout(() => terminateOwnedProcess(child, "SIGKILL"), 250).unref();
  };
  const handleLine = (line: string) => {
    if (!line) return;
    try {
      const message = parseJsonLine(line) as Record<string, unknown>;
      switch (message.kind) {
        case "READY":
          if (typeof message.engineVersion !== "string" || !message.engineVersion) { fatal = "READY omitted engineVersion"; abortOnProtocolFailure(); }
          else {
            engineVersion = message.engineVersion;
            readyMs = Math.round(performance.now() - started);
          }
          break;
        case "HEARTBEAT":
          if (message.phase === "before-compile") heartbeatBefore += 1;
          if (message.phase === "during-compile") heartbeatDuring += 1;
          break;
        case "COMPILE_START":
          if (compileStartMs !== null) { fatal = "worker emitted duplicate COMPILE_START"; abortOnProtocolFailure(); }
          else {
            compileStartMs = Math.round(performance.now() - started);
            deadlineTimer = setTimeout(stopAtDeadline, deadlineMs);
          }
          break;
        case "COMPILE_COMPLETE":
        case "DONE":
          if (message.kind === "COMPILE_COMPLETE") compileCompleteMs = Math.round(performance.now() - started);
          if (deadlineTimer) clearTimeout(deadlineTimer);
          break;
        case "FATAL":
          fatal = typeof message.error === "string" ? message.error : "worker emitted FATAL without error";
          abortOnProtocolFailure();
          break;
        default:
          fatal = `unexpected stress-worker message kind: ${String(message.kind)}`;
          abortOnProtocolFailure();
      }
    } catch (error) {
      malformed = true;
      fatal = error instanceof Error ? error.message : String(error);
      abortOnProtocolFailure();
    }
  };
  let lineBuffer = "";
  child.stdout?.on("data", (chunk: string) => {
    stdout = bounded(stdout, chunk);
    lineBuffer += chunk;
    let newline = lineBuffer.indexOf("\n");
    while (newline >= 0) {
      handleLine(lineBuffer.slice(0, newline).trim());
      lineBuffer = lineBuffer.slice(newline + 1);
      newline = lineBuffer.indexOf("\n");
    }
  });
  child.stderr?.on("data", (chunk: string) => { stderr = bounded(stderr, chunk); });

  const startupTimer = setTimeout(() => {
    if (readyMs === null) {
      fatal = fatal ?? "stress worker did not report READY before startup deadline";
      terminateOwnedProcess(child);
    }
  }, 60_000);
  const close = await reap(child);
  clearTimeout(startupTimer);
  if (deadlineTimer) clearTimeout(deadlineTimer);
  if (lineBuffer.trim()) handleLine(lineBuffer.trim());
  const compileStarted = compileStartMs !== null;
  const compileCompleted = compileCompleteMs !== null;
  const diagnostics = [
    ...(fatal ? [fatal] : []),
    ...(malformed ? ["malformed stress-worker output rejected"] : []),
    ...(stderr.trim() ? [`worker stderr: ${stderr.trim()}`] : []),
    ...(compileStarted ? [] : ["COMPILE_START was not observed"]),
    ...(deadlineReached ? ["external deadline started on COMPILE_START"] : []),
  ];
  return {
    child: "wasm-stress-child.ts",
    engineVersion,
    readyMs,
    compileStarted,
    compileCompleted,
    compileStartMs,
    compileCompleteMs,
    deadlineMs,
    terminatedMs: killStartedMs,
    terminationAfterCompileMs: killStartedMs !== null && compileStartMs !== null ? killStartedMs - compileStartMs : null,
    heartbeatBefore,
    heartbeatDuring,
    exitCode: close.exitCode,
    signal: close.signal,
    deadlineReached,
    stdout,
    stderr,
    diagnostics,
  };
}
