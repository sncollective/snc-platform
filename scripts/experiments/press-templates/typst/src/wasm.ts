import { spawn, type ChildProcess } from "node:child_process";
import { access, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { sha256File } from "./evidence.ts";
import { parseJsonLine, terminateOwnedProcess } from "./process.ts";
import type { ProbeCase, ProbeResult, ProbeStatus, RunKind } from "./types.ts";

interface WorkerMessage {
  kind: "ready" | "result" | "fatal";
  requestId?: string;
  engineVersion?: string;
  initFetchAttempts?: string[];
  result?: Record<string, unknown>;
  error?: string;
}

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

async function fileHash(path: string): Promise<string | undefined> {
  if (!(await exists(path))) return undefined;
  try { return await sha256File(path); } catch { return undefined; }
}

function validStatus(value: unknown): value is ProbeStatus {
  return ["fit", "overflow", "diagnostic", "timeout", "failed"].includes(String(value));
}

function bunRuntime(): string {
  return process.env.BUN_BIN ?? (typeof Bun !== "undefined" ? process.execPath : "bun");
}

class WasmWorkerSession {
  readonly child: ChildProcess;
  readonly initFetchAttempts: string[];
  readonly engineVersion: string;
  private buffer = "";
  private readonly messages: WorkerMessage[] = [];
  private readonly waiters: Array<(message: WorkerMessage) => void> = [];
  private stderr = "";
  private peakRssBytes: number | null = null;

  private constructor(child: ChildProcess, ready: WorkerMessage) {
    this.child = child;
    this.initFetchAttempts = ready.initFetchAttempts ?? [];
    this.engineVersion = ready.engineVersion ?? "unknown";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => this.acceptOutput(chunk));
    child.stderr?.on("data", (chunk: string) => {
      this.stderr = (this.stderr + chunk).slice(-64 * 1024);
    });
  }

  static async start(options: { packageRoot: string; workerPath: string; wasmPath: string; fontPaths: string[] }): Promise<WasmWorkerSession> {
    const child = spawn(bunRuntime(), ["--no-env-file", "run", options.workerPath], {
      cwd: options.packageRoot,
      detached: process.platform !== "win32",
      env: {
        ...process.env,
        SNC_TYPST_WORKER_WASM: options.wasmPath,
        SNC_TYPST_WORKER_FONTS: JSON.stringify(options.fontPaths),
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const session = await waitForReady(child, 60_000);
    return new WasmWorkerSession(child, session);
  }

  private acceptOutput(chunk: string): void {
    this.buffer += chunk;
    let newline = this.buffer.indexOf("\n");
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      newline = this.buffer.indexOf("\n");
      if (!line) continue;
      let message: WorkerMessage;
      try {
        message = parseJsonLine(line) as WorkerMessage;
      } catch (error) {
        this.messages.push({ kind: "fatal", error: error instanceof Error ? error.message : String(error) });
        continue;
      }
      const waiter = this.waiters.shift();
      if (waiter) waiter(message);
      else this.messages.push(message);
    }
  }

  async request(request: Record<string, unknown>, timeoutMs: number): Promise<{ message: WorkerMessage; elapsedMs: number; peakRssBytes: number | null }> {
    const requestId = String(request.requestId);
    const started = performance.now();
    const poll = setInterval(async () => {
      if (!this.child.pid || process.platform === "win32") return;
      try {
        const status = await Bun.file(`/proc/${this.child.pid}/status`).text();
        const match = status.match(/^VmRSS:\s+(\d+)\s+kB$/m);
        if (match?.[1]) {
          const rss = Number(match[1]) * 1024;
          if (this.peakRssBytes === null || rss > this.peakRssBytes) this.peakRssBytes = rss;
        }
      } catch {
        // RSS is an optional observation; preserve null when unavailable.
      }
    }, 20);
    const messagePromise = new Promise<WorkerMessage>((resolve, reject) => {
      const existing = this.messages.findIndex((message) => message.kind === "result" && message.requestId === requestId);
      if (existing >= 0) { resolve(this.messages.splice(existing, 1)[0]!); return; }
      const timeout = setTimeout(() => {
        const index = this.waiters.indexOf(resolve);
        if (index >= 0) this.waiters.splice(index, 1);
        reject(new Error(`WASM worker request exceeded ${timeoutMs}ms deadline`));
      }, timeoutMs);
      this.waiters.push((message) => {
        clearTimeout(timeout);
        if (message.kind === "result" && message.requestId === requestId) resolve(message);
        else if (message.kind === "fatal") reject(new Error(message.error ?? "WASM worker failed"));
        else this.waiters.push((next) => resolve(next));
      });
    });
    this.child.stdin?.write(JSON.stringify(request) + "\n");
    try {
      const message = await messagePromise;
      return { message, elapsedMs: Math.round((performance.now() - started) * 100) / 100, peakRssBytes: this.peakRssBytes };
    } finally {
      clearInterval(poll);
    }
  }

  close(): void {
    terminateOwnedProcess(this.child);
    setTimeout(() => terminateOwnedProcess(this.child, "SIGKILL"), 250).unref();
  }
}

async function waitForReady(child: ChildProcess, timeoutMs: number): Promise<WorkerMessage> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const timeout = setTimeout(() => {
      terminateOwnedProcess(child);
      reject(new Error(`WASM worker initialization exceeded ${timeoutMs}ms deadline`));
    }, timeoutMs);
    const onData = (chunk: Buffer | string) => {
      buffer += chunk.toString();
      const newline = buffer.indexOf("\n");
      if (newline < 0) return;
      const line = buffer.slice(0, newline).trim();
      try {
        const message = parseJsonLine(line) as WorkerMessage;
        if (message.kind === "ready") {
          clearTimeout(timeout);
          child.stdout?.off("data", onData);
          resolve(message);
        } else {
          clearTimeout(timeout);
          child.stdout?.off("data", onData);
          reject(new Error(message.error ?? "WASM worker did not become ready"));
        }
      } catch (error) {
        clearTimeout(timeout);
        child.stdout?.off("data", onData);
        reject(error);
      }
    };
    child.stdout?.on("data", onData);
    child.once("error", (error) => { clearTimeout(timeout); reject(error); });
  });
}

export async function runWasmCases(options: {
  fixture: ProbeCase;
  packageRoot: string;
  workerPath: string;
  wasmPath: string;
  fontPaths: string[];
  caseRoot: string;
  outputRoot: string;
  repeats: number;
}): Promise<ProbeResult[]> {
  const session = await WasmWorkerSession.start(options);
  const results: ProbeResult[] = [];
  try {
    for (let repeat = 0; repeat < options.repeats; repeat += 1) {
      const runKind: RunKind = repeat === 0 ? "cold" : "warm";
      const outputRoot = join(options.outputRoot, `repeat-${repeat + 1}`);
      await mkdir(outputRoot, { recursive: true });
      const contentPath = join(options.caseRoot, "content.json");
      const imagePath = options.fixture.content.image === "hero.svg" ? join(options.caseRoot, "hero.svg") : undefined;
      const requestId = `${options.fixture.id}-${repeat + 1}`;
      const request = {
        kind: "run",
        requestId,
        fixture: options.fixture,
        sourcePath: join(options.caseRoot, "press.typ"),
        contentPath,
        ...(imagePath ? { imagePath } : {}),
        wasmPath: options.wasmPath,
        fontPaths: options.fontPaths,
        outputRoot,
      };
      const started = performance.now();
      try {
        const response = await session.request(request, 60_000);
        const payload = response.message.result;
        const status = validStatus(payload?.status) ? payload.status : "failed";
        const outputPath = join(outputRoot, "output.pdf");
        const measurementPath = join(outputRoot, "measurement.pdf");
        const outputSha256 = await fileHash(outputPath);
        const measurementOutputSha256 = await fileHash(measurementPath);
        const fit = payload?.fit && typeof payload.fit === "object" ? payload.fit as ProbeResult["fit"] : undefined;
        const diagnostics = Array.isArray(payload?.diagnostics) ? payload.diagnostics.map(String) : ["worker result omitted diagnostics"];
        results.push({
          caseId: options.fixture.id,
          engine: "bun-wasm",
          runKind,
          engineVersion: String(payload?.engineVersion ?? session.engineVersion),
          status,
          expected: options.fixture.expected,
          ...(fit ? { fit } : {}),
          diagnostics,
          elapsedMs: response.elapsedMs,
          compileElapsedMs: Number(payload?.compileElapsedMs ?? 0),
          peakRssBytes: response.peakRssBytes,
          ...(outputSha256 ? { outputSha256 } : {}),
          ...(measurementOutputSha256 ? { measurementOutputSha256 } : {}),
          pdfEmittedDespiteStatus: Boolean(outputSha256) && status !== "fit",
          fetchAttempts: [
            ...session.initFetchAttempts,
            ...(Array.isArray(payload?.fetchAttempts) ? payload.fetchAttempts.map(String) : []),
          ],
          ...(outputSha256 ? { outputPath } : {}),
          ...(measurementOutputSha256 ? { measurementPath } : {}),
        });
      } catch (error) {
        results.push({
          caseId: options.fixture.id,
          engine: "bun-wasm",
          runKind,
          engineVersion: session.engineVersion,
          status: "timeout",
          expected: options.fixture.expected,
          diagnostics: [error instanceof Error ? error.message : String(error), ...(session.stderr ? [session.stderr.slice(-2000)] : [])],
          elapsedMs: Math.round((performance.now() - started) * 100) / 100,
          peakRssBytes: session.peakRssBytes,
          pdfEmittedDespiteStatus: false,
          fetchAttempts: [...session.initFetchAttempts],
        });
        break;
      }
    }
  } finally {
    session.close();
  }
  return results;
}
