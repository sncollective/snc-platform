import { spawn, type ChildProcess } from "node:child_process";
import { access, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { sha256File } from "./evidence.ts";
import { parseJsonLine, terminateAndReapOwnedProcess } from "./process.ts";
import type { FitObservation, ProbeCase, ProbeResult, ProbeStatus, RunKind } from "./types.ts";

interface WorkerMessage {
  kind: "ready" | "result" | "fatal";
  requestId?: string;
  engineVersion?: string;
  initFetchAttempts?: string[];
  result?: Record<string, unknown>;
  error?: string;
}

const statuses = new Set<ProbeStatus>(["fit", "overflow", "diagnostic", "timeout", "failed"]);

export class WorkerProtocolError extends Error {}
export class WorkerDeadlineError extends Error {}
export class WorkerCrashError extends Error {}

export interface ValidatedWorkerResult {
  status: ProbeStatus;
  engineVersion: string;
  fit?: FitObservation;
  diagnostics: string[];
  compileElapsedMs: number;
  fetchAttempts: string[];
}

function validStatus(value: unknown): value is ProbeStatus {
  return typeof value === "string" && statuses.has(value as ProbeStatus);
}

function fitObservation(value: unknown): FitObservation | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.widthPt !== "number" || !Number.isFinite(candidate.widthPt)) return undefined;
  if (typeof candidate.heightPt !== "number" || !Number.isFinite(candidate.heightPt)) return undefined;
  if (typeof candidate.limitPt !== "number" || !Number.isFinite(candidate.limitPt)) return undefined;
  if (typeof candidate.fits !== "boolean") return undefined;
  return { widthPt: candidate.widthPt, heightPt: candidate.heightPt, limitPt: candidate.limitPt, fits: candidate.fits };
}

export function validateWorkerResult(payload: unknown, options: { outputExists: boolean; outputSha256?: string }): ValidatedWorkerResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new WorkerProtocolError("worker result receipt is missing");
  const value = payload as Record<string, unknown>;
  if (!validStatus(value.status)) throw new WorkerProtocolError("worker result status is missing or invalid");
  if (typeof value.engineVersion !== "string" || !value.engineVersion) throw new WorkerProtocolError("worker result engineVersion is missing or invalid");
  if (!Array.isArray(value.diagnostics) || !value.diagnostics.every((item) => typeof item === "string")) throw new WorkerProtocolError("worker result diagnostics are missing or invalid");
  if (!Array.isArray(value.fetchAttempts) || !value.fetchAttempts.every((item) => typeof item === "string")) throw new WorkerProtocolError("worker result fetchAttempts are missing or invalid");
  const compileElapsedMs = value.compileElapsedMs;
  if (typeof compileElapsedMs !== "number" || !Number.isFinite(compileElapsedMs) || compileElapsedMs < 0) throw new WorkerProtocolError("worker result compileElapsedMs is missing or invalid");
  const fit = value.fit === undefined || value.fit === null ? undefined : fitObservation(value.fit);
  if (value.fit !== undefined && value.fit !== null && !fit) throw new WorkerProtocolError("worker result fit fields are missing or invalid");
  if ((value.status === "fit" || value.status === "overflow") && !fit) throw new WorkerProtocolError(`worker status ${value.status} requires a valid fit observation`);
  if (value.status === "fit" && (!options.outputExists || !options.outputSha256)) throw new WorkerProtocolError("worker reported fit without a PDF output");
  return { status: value.status, engineVersion: value.engineVersion, ...(fit ? { fit } : {}), diagnostics: value.diagnostics as string[], compileElapsedMs, fetchAttempts: value.fetchAttempts as string[] };
}

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

async function fileHash(path: string): Promise<string | undefined> {
  if (!(await exists(path))) return undefined;
  try { return await sha256File(path); } catch { return undefined; }
}

function bunRuntime(): string {
  return process.env.BUN_BIN ?? (typeof Bun !== "undefined" ? process.execPath : "bun");
}

function reap(child: ChildProcess): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve({ exitCode: child.exitCode, signal: child.signalCode });
    else child.once("close", (exitCode, signal) => resolve({ exitCode, signal }));
  });
}

class WasmWorkerSession {
  readonly child: ChildProcess;
  readonly initFetchAttempts: string[];
  readonly engineVersion: string;
  readonly startupStderr: string;
  stderr = "";
  peakRssBytes: number | null = null;
  private buffer = "";
  private closed: { exitCode: number | null; signal: NodeJS.Signals | null } | null = null;
  private pending: { requestId: string; resolve: (message: WorkerMessage) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private closing: Promise<void> | null = null;

  private constructor(child: ChildProcess, ready: WorkerMessage, startupStderr: string) {
    this.child = child;
    this.initFetchAttempts = ready.initFetchAttempts ?? [];
    this.engineVersion = ready.engineVersion ?? "unknown";
    this.startupStderr = startupStderr;
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => this.acceptOutput(chunk));
    child.stderr?.on("data", (chunk: string) => { this.stderr = (this.stderr + chunk).slice(-64 * 1024); });
    child.once("close", (exitCode, signal) => {
      this.closed = { exitCode, signal };
      if (this.pending) {
        clearTimeout(this.pending.timer);
        this.pending.reject(new WorkerCrashError(`WASM worker closed before request ${this.pending.requestId} completed (exit=${exitCode}, signal=${signal ?? "none"})`));
        this.pending = null;
      }
    });
  }

  static async start(options: { packageRoot: string; workerPath: string; wasmPath: string; fontPaths: string[]; startupTimeoutMs?: number }): Promise<WasmWorkerSession> {
    const child = spawn(bunRuntime(), ["--no-env-file", "run", options.workerPath], {
      cwd: options.packageRoot,
      detached: process.platform !== "win32",
      env: { ...process.env, SNC_TYPST_WORKER_WASM: options.wasmPath, SNC_TYPST_WORKER_FONTS: JSON.stringify(options.fontPaths) },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const ready = await waitForReady(child, options.startupTimeoutMs ?? 60_000);
    return new WasmWorkerSession(child, ready.message, ready.stderr);
  }

  private acceptOutput(chunk: string): void {
    this.buffer += chunk;
    let newline = this.buffer.indexOf("\n");
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      newline = this.buffer.indexOf("\n");
      if (!line) continue;
      if (!this.pending) continue;
      let message: WorkerMessage;
      try { message = parseJsonLine(line) as WorkerMessage; }
      catch (error) {
        this.rejectPending(new WorkerProtocolError(error instanceof Error ? error.message : String(error)));
        continue;
      }
      if (message.kind === "result" && message.requestId === this.pending.requestId) this.resolvePending(message);
      else this.rejectPending(new WorkerProtocolError(`unexpected worker message for request ${this.pending.requestId}`));
    }
  }

  private resolvePending(message: WorkerMessage): void {
    if (!this.pending) return;
    const pending = this.pending;
    this.pending = null;
    clearTimeout(pending.timer);
    pending.resolve(message);
  }

  private rejectPending(error: Error): void {
    if (!this.pending) return;
    const pending = this.pending;
    this.pending = null;
    clearTimeout(pending.timer);
    pending.reject(error);
  }

  async request(request: Record<string, unknown>, timeoutMs: number): Promise<{ message: WorkerMessage; elapsedMs: number; peakRssBytes: number | null }> {
    if (this.pending) throw new WorkerProtocolError("worker request overlap");
    if (this.closed) throw new WorkerCrashError(`WASM worker is closed (exit=${this.closed.exitCode}, signal=${this.closed.signal ?? "none"})`);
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
      } catch { /* optional observation */ }
    }, 20);
    try {
      const message = await new Promise<WorkerMessage>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending = null;
          reject(new WorkerDeadlineError(`WASM worker request exceeded ${timeoutMs}ms deadline`));
          void this.close();
        }, timeoutMs);
        this.pending = { requestId, resolve, reject, timer };
        this.child.stdin?.write(JSON.stringify(request) + "\n", (error) => {
          if (error) this.rejectPending(new WorkerCrashError(`failed to write WASM worker request: ${error.message}`));
        });
      });
      return { message, elapsedMs: Math.round((performance.now() - started) * 100) / 100, peakRssBytes: this.peakRssBytes };
    } finally { clearInterval(poll); }
  }

  close(): Promise<void> {
    this.closing ??= (async () => {
      this.rejectPending(new WorkerCrashError("WASM worker session closed before request completed"));
      await terminateAndReapOwnedProcess(this.child);
    })();
    return this.closing;
  }
}

async function waitForReady(child: ChildProcess, timeoutMs: number): Promise<{ message: WorkerMessage; stderr: string }> {
  let stderr = "";
  child.stderr?.setEncoding("utf8");
  child.stderr?.on("data", (chunk: string) => { stderr = (stderr + chunk).slice(-64 * 1024); });
  return new Promise((resolve, reject) => {
    let buffer = "";
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (timeout) clearTimeout(timeout);
      child.stdout?.off("data", onData);
    };
    const finishReject = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      void terminateAndReapOwnedProcess(child).then(() => reject(error));
    };
    const finishResolve = (message: WorkerMessage) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ message, stderr });
    };
    timeout = setTimeout(() => finishReject(new WorkerDeadlineError(`WASM worker initialization exceeded ${timeoutMs}ms deadline`)), timeoutMs);
    const onData = (chunk: Buffer | string) => {
      buffer += chunk.toString();
      const newline = buffer.indexOf("\n");
      if (newline < 0) return;
      const line = buffer.slice(0, newline).trim();
      try {
        const message = parseJsonLine(line) as WorkerMessage;
        if (message.kind === "ready") finishResolve(message);
        else finishReject(new WorkerCrashError(message.error ?? "WASM worker did not become ready"));
      } catch (error) { finishReject(error instanceof Error ? error : new Error(String(error))); }
    };
    child.stdout?.on("data", onData);
    child.once("error", (error) => finishReject(error));
    child.once("close", (exitCode, signal) => { if (exitCode !== null || signal) finishReject(new WorkerCrashError(`WASM worker exited before READY (exit=${exitCode}, signal=${signal ?? "none"})`)); });
  });
}

export async function runWasmCases(options: { fixture: ProbeCase; packageRoot: string; workerPath: string; wasmPath: string; fontPaths: string[]; caseRoot: string; outputRoot: string; repeats: number; startupTimeoutMs?: number }): Promise<ProbeResult[]> {
  let session: WasmWorkerSession;
  try {
    session = await WasmWorkerSession.start(options);
  } catch (error) {
    const diagnostics = [error instanceof Error ? error.message : String(error)];
    return Array.from({ length: options.repeats }, (_, index): ProbeResult => ({ caseId: options.fixture.id, engine: "bun-wasm", runKind: index === 0 ? "cold" : "warm", engineVersion: "unknown", status: "failed", expected: options.fixture.expected, diagnostics, elapsedMs: 0, peakRssBytes: null, pdfEmittedDespiteStatus: false, fetchAttempts: [], contentPath: join(options.caseRoot, "content.json") }));
  }
  const results: ProbeResult[] = [];
  try {
    for (let repeat = 0; repeat < options.repeats; repeat += 1) {
      const runKind: RunKind = repeat === 0 ? "cold" : "warm";
      const outputRoot = join(options.outputRoot, `repeat-${repeat + 1}`);
      await mkdir(outputRoot, { recursive: true });
      const request = {
        kind: "run", requestId: `${options.fixture.id}-${repeat + 1}`, fixture: options.fixture,
        sourcePath: join(options.caseRoot, "press.typ"), contentPath: join(options.caseRoot, "content.json"),
        ...(options.fixture.content.image === "hero.svg" ? { imagePath: join(options.caseRoot, "hero.svg") } : {}),
        wasmPath: options.wasmPath, fontPaths: options.fontPaths, outputRoot,
      };
      const started = performance.now();
      try {
        const response = await session.request(request, 60_000);
        const payload = response.message.result;
        const outputPath = join(outputRoot, "output.pdf");
        const measurementPath = join(outputRoot, "measurement.pdf");
        const outputSha256 = await fileHash(outputPath);
        const measurementOutputSha256 = await fileHash(measurementPath);
        const validated = validateWorkerResult(payload, { outputExists: Boolean(outputSha256), outputSha256 });
        results.push({ caseId: options.fixture.id, engine: "bun-wasm", runKind, engineVersion: validated.engineVersion, status: validated.status, expected: options.fixture.expected, ...(validated.fit ? { fit: validated.fit } : {}), diagnostics: validated.diagnostics, elapsedMs: response.elapsedMs, compileElapsedMs: validated.compileElapsedMs, peakRssBytes: response.peakRssBytes, ...(outputSha256 ? { outputSha256 } : {}), ...(measurementOutputSha256 ? { measurementOutputSha256 } : {}), pdfEmittedDespiteStatus: Boolean(outputSha256) && validated.status !== "fit", fetchAttempts: [...session.initFetchAttempts, ...validated.fetchAttempts], contentPath: join(options.caseRoot, "content.json"), ...(outputSha256 ? { outputPath } : {}), ...(measurementOutputSha256 ? { measurementPath } : {}) });
      } catch (error) {
        const status: ProbeStatus = error instanceof WorkerDeadlineError ? "timeout" : "failed";
        results.push({ caseId: options.fixture.id, engine: "bun-wasm", runKind, engineVersion: session.engineVersion, status, expected: options.fixture.expected, diagnostics: [error instanceof Error ? error.message : String(error), ...(session.startupStderr ? [session.startupStderr.slice(-2000)] : []), ...(session.stderr ? [session.stderr.slice(-2000)] : [])], elapsedMs: Math.round((performance.now() - started) * 100) / 100, peakRssBytes: session.peakRssBytes, pdfEmittedDespiteStatus: false, fetchAttempts: [...session.initFetchAttempts], contentPath: join(options.caseRoot, "content.json") });
        break;
      }
    }
  } finally { await session.close(); }
  return results;
}
