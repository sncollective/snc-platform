export type Engine = "cli" | "bun-wasm";
export type ProbeStatus = "fit" | "overflow" | "diagnostic" | "timeout" | "failed";
export type RunKind = "cold" | "warm";

export interface ProbeCase {
  id: string;
  content: Record<string, unknown>;
  expected: ProbeStatus;
  note: string;
}

export interface FitObservation {
  widthPt: number;
  heightPt: number;
  limitPt: number;
  fits: boolean;
}

export interface ProbeResult {
  caseId: string;
  engine: Engine;
  runKind: RunKind;
  engineVersion: string;
  status: ProbeStatus;
  expected: ProbeStatus;
  fit?: FitObservation;
  diagnostics: string[];
  elapsedMs: number;
  compileElapsedMs?: number;
  peakRssBytes: number | null;
  outputSha256?: string;
  measurementOutputSha256?: string;
  pdfEmittedDespiteStatus: boolean;
  fetchAttempts: string[];
  contentPath?: string;
  outputPath?: string;
  measurementPath?: string;
  textSha256?: string;
  rasterSha256?: string;
  command?: string[];
}

export interface ProbeReceipt {
  generatedAt: string;
  packageRoot: string;
  cliVersion: string;
  wasmVersion: string;
  packageVersions: Record<string, string>;
  hashes: Record<string, string>;
  results: ProbeResult[];
  repeats: RepeatComparison[];
  cancellation: CancellationObservation;
  limitations: string[];
}

export interface RepeatComparison {
  engine: Engine;
  caseId: string;
  runs: number;
  runKinds: RunKind[];
  byteStable: boolean | null;
  normalizedStable: boolean | null;
  rasterStable: boolean | null;
  statuses: ProbeStatus[];
}

export interface CancellationObservation {
  child: string;
  engineVersion: string | null;
  readyMs: number | null;
  compileStarted: boolean;
  compileCompleted: boolean;
  compileStartMs: number | null;
  compileCompleteMs: number | null;
  deadlineMs: number;
  lifecycleDeadlineMs: number;
  compileDeadlineReached: boolean;
  lifecycleDeadlineReached: boolean;
  terminationStartedMs: number | null;
  terminatedMs: number | null;
  reapedMs: number | null;
  terminationAfterCompileMs: number | null;
  heartbeatBefore: number;
  heartbeatDuring: number;
  exitCode: number | null;
  signal: string | null;
  deadlineReached: boolean;
  stdout: string;
  stderr: string;
  diagnostics: string[];
}
