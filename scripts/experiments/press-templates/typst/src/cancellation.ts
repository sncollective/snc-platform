import { spawn } from "node:child_process";
import { parseJsonLine, reapOwnedProcess, terminateAndReapOwnedProcess } from "./process.ts";
import type { CancellationObservation } from "./types.ts";

const MAX_OUTPUT_BYTES = 64 * 1024;

function bunRuntime(): string {
  return process.env.BUN_BIN ?? (typeof Bun !== "undefined" ? process.execPath : "bun");
}

function bounded(current: string, chunk: string): string {
  const next = current + chunk;
  return next.length <= MAX_OUTPUT_BYTES ? next : next.slice(0, MAX_OUTPUT_BYTES) + "\n[output truncated]";
}

export async function runCancellationProbe(options: {
  packageRoot: string;
  workerPath: string;
  wasmPath: string;
  fontPaths: string[];
  lifecycleDeadlineMs?: number;
  compileDeadlineMs?: number;
}): Promise<CancellationObservation> {
  const compileDeadlineMs = options.compileDeadlineMs ?? 300;
  const lifecycleDeadlineMs = options.lifecycleDeadlineMs ?? 10_000;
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
  let compileDeadlineReached = false;
  let lifecycleDeadlineReached = false;
  let lifecycleTimer: ReturnType<typeof setTimeout> | undefined;
  let compileTimer: ReturnType<typeof setTimeout> | undefined;
  let terminationStartedMs: number | null = null;
  let reapedMs: number | null = null;
  let termination: Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> | null = null;

  const clearTimers = () => {
    if (lifecycleTimer) clearTimeout(lifecycleTimer);
    if (compileTimer) clearTimeout(compileTimer);
    lifecycleTimer = undefined;
    compileTimer = undefined;
  };
  const terminate = (reason: "compile" | "lifecycle" | "protocol") => {
    if (reason === "compile") compileDeadlineReached = true;
    if (reason === "lifecycle") lifecycleDeadlineReached = true;
    if (!termination) {
      terminationStartedMs = Math.round(performance.now() - started);
      termination = terminateAndReapOwnedProcess(child);
    }
    return termination;
  };
  const stopAtCompileDeadline = () => { void terminate("compile"); };
  const stopAtLifecycleDeadline = () => { void terminate("lifecycle"); };

  child.once("close", () => {
    reapedMs = Math.round(performance.now() - started);
    clearTimers();
  });
  child.once("error", (error) => {
    fatal = fatal ?? `stress worker spawn failed: ${error instanceof Error ? error.message : String(error)}`;
    void terminate("protocol");
  });

  const handleLine = (line: string) => {
    if (!line) return;
    try {
      const message = parseJsonLine(line) as Record<string, unknown>;
      switch (message.kind) {
        case "READY":
          if (typeof message.engineVersion !== "string" || !message.engineVersion) {
            fatal = "READY omitted engineVersion";
            void terminate("protocol");
          } else {
            engineVersion = message.engineVersion;
            readyMs = Math.round(performance.now() - started);
          }
          break;
        case "HEARTBEAT":
          if (message.phase === "before-compile") heartbeatBefore += 1;
          if (message.phase === "during-compile") heartbeatDuring += 1;
          break;
        case "COMPILE_START":
          if (compileStartMs !== null) {
            fatal = "worker emitted duplicate COMPILE_START";
            void terminate("protocol");
          } else {
            compileStartMs = Math.round(performance.now() - started);
            compileTimer = setTimeout(stopAtCompileDeadline, compileDeadlineMs);
          }
          break;
        case "COMPILE_COMPLETE":
          compileCompleteMs = Math.round(performance.now() - started);
          if (compileTimer) clearTimeout(compileTimer);
          compileTimer = undefined;
          break;
        case "DONE":
          if (compileTimer) clearTimeout(compileTimer);
          compileTimer = undefined;
          break;
        case "FATAL":
          fatal = typeof message.error === "string" ? message.error : "worker emitted FATAL without error";
          void terminate("protocol");
          break;
        default:
          fatal = `unexpected stress-worker message kind: ${String(message.kind)}`;
          void terminate("protocol");
      }
    } catch (error) {
      malformed = true;
      fatal = error instanceof Error ? error.message : String(error);
      void terminate("protocol");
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

  lifecycleTimer = setTimeout(stopAtLifecycleDeadline, lifecycleDeadlineMs);
  const close = termination ? await termination : await reapOwnedProcess(child);
  clearTimers();
  if (lineBuffer.trim()) handleLine(lineBuffer.trim());
  const compileStarted = compileStartMs !== null;
  const compileCompleted = compileCompleteMs !== null;
  const deadlineReached = compileDeadlineReached || lifecycleDeadlineReached;
  const diagnostics = [
    ...(fatal ? [fatal] : []),
    ...(malformed ? ["malformed stress-worker output rejected"] : []),
    ...(stderr.trim() ? [`worker stderr: ${stderr.trim()}`] : []),
    ...(compileStarted ? [] : ["COMPILE_START was not observed"]),
    ...(compileDeadlineReached ? [`compile deadline reached after ${compileDeadlineMs}ms`] : []),
    ...(lifecycleDeadlineReached ? [`lifecycle deadline reached after ${lifecycleDeadlineMs}ms`] : []),
  ];
  return {
    child: "wasm-stress-child.ts",
    engineVersion,
    readyMs,
    compileStarted,
    compileCompleted,
    compileStartMs,
    compileCompleteMs,
    deadlineMs: compileDeadlineMs,
    lifecycleDeadlineMs,
    compileDeadlineReached,
    lifecycleDeadlineReached,
    terminationStartedMs,
    terminatedMs: reapedMs,
    reapedMs,
    terminationAfterCompileMs: reapedMs !== null && compileStartMs !== null ? reapedMs - compileStartMs : null,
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
