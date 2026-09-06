import { spawn } from "node:child_process";
import { terminateOwnedProcess } from "./process.ts";
import type { CancellationObservation } from "./types.ts";

function bunRuntime(): string {
  return process.env.BUN_BIN ?? (typeof Bun !== "undefined" ? process.execPath : "bun");
}

export async function runCancellationProbe(packageRoot: string, childPath: string): Promise<CancellationObservation> {
  const deadlineMs = 300;
  const started = performance.now();
  const child = spawn(bunRuntime(), ["--no-env-file", "run", childPath], {
    cwd: packageRoot,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.setEncoding("utf8");
  let output = "";
  let readyMs: number | null = null;
  let terminatedMs: number | null = null;
  let heartbeatCount = 0;
  child.stdout?.on("data", (chunk: string) => {
    output += chunk;
    if (output.includes("READY") && readyMs === null) readyMs = Math.round(performance.now() - started);
    heartbeatCount = (output.match(/HEARTBEAT \d+/g) ?? []).length;
  });
  const readyDeadline = setTimeout(() => {
    if (readyMs === null) terminateOwnedProcess(child);
  }, 10_000);
  while (readyMs === null && child.exitCode === null && child.signalCode === null) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  clearTimeout(readyDeadline);
  const deadlineStart = performance.now();
  if (readyMs !== null) {
    await new Promise((resolve) => setTimeout(resolve, deadlineMs));
    terminateOwnedProcess(child);
    terminatedMs = Math.round(performance.now() - deadlineStart);
  }
  const close = await new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve({ exitCode: child.exitCode, signal: child.signalCode });
    else child.once("close", (exitCode, signal) => resolve({ exitCode, signal }));
  });
  return {
    child: "heartbeat-child.ts",
    readyMs,
    deadlineMs,
    terminatedMs,
    heartbeatCount,
    exitCode: close.exitCode,
    signal: close.signal,
    timedOut: readyMs !== null && terminatedMs !== null && terminatedMs >= deadlineMs,
    diagnostics: [
      "deadline starts after READY, excluding startup",
      ...(readyMs === null ? ["child never reported READY"] : []),
      ...(heartbeatCount === 0 && readyMs !== null ? ["no post-ready heartbeat observed"] : []),
    ],
  };
}
