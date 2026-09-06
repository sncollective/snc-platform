import { access, mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { diagnosticsFromProcess, runBounded } from "./process.ts";
import { parseFitMarker, sha256File } from "./evidence.ts";
import type { ProbeCase, ProbeResult, RunKind } from "./types.ts";

const TIMEOUT_MS = 45_000;
const RESOURCE_DIAGNOSTIC = /(?:unknown\s+font|missing\s+font|font(?:\s+family)?[^\n]*(?:not found|unknown|does not exist)|(?:file|image)[^\n]*(?:not found|does not exist)|(?:not found|does not exist)[^\n]*(?:file|image))/i;

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

async function fileHash(path: string): Promise<string | undefined> {
  if (!(await exists(path))) return undefined;
  try { return await sha256File(path); } catch { return undefined; }
}

export async function runCliCase(options: {
  fixture: ProbeCase;
  packageRoot: string;
  caseRoot: string;
  outputRoot: string;
  runKind: RunKind;
}): Promise<ProbeResult> {
  const { fixture, packageRoot, caseRoot, outputRoot, runKind } = options;
  await mkdir(outputRoot, { recursive: true });
  const cacheRoot = join(outputRoot, "package-cache");
  const measurePath = join(outputRoot, "measurement.pdf");
  const strictPath = join(outputRoot, "output.pdf");
  const typst = process.env.SNC_TYPST_BIN ?? "typst";
  const shared = [
    "compile",
    "--root", caseRoot,
    "--font-path", join(caseRoot, "fonts"),
    "--ignore-system-fonts",
    "--ignore-embedded-fonts",
    "--package-cache-path", cacheRoot,
    "--creation-timestamp", "0",
    "--diagnostic-format", "short",
    join(caseRoot, "press.typ"),
  ];
  const measurement = await runBounded(typst, [...shared, "--input", "strict=false", measurePath], { cwd: packageRoot, timeoutMs: TIMEOUT_MS });
  const measurementText = await readPdfText(measurePath, packageRoot);
  const fit = parseFitMarker(measurementText.text);
  const strict = await runBounded(typst, [...shared, "--input", "strict=true", strictPath], { cwd: packageRoot, timeoutMs: TIMEOUT_MS });
  const diagnostics = [
    ...diagnosticsFromProcess(measurement),
    ...diagnosticsFromProcess(strict),
    ...measurementText.diagnostics,
  ].filter((diagnostic, index, all) => all.indexOf(diagnostic) === index).slice(0, 40);
  const outputExists = await exists(strictPath);
  const measurementExists = await exists(measurePath);
  const timedOut = measurement.timedOut || strict.timedOut;
  const resourceDiagnostic = diagnostics.some((line) => RESOURCE_DIAGNOSTIC.test(line));
  const engineVersion = await cliVersion(typst, packageRoot);
  const validVersion = isValidCliVersion(engineVersion);
  const overflowDiagnostic = Boolean(fit && !fit.fits && diagnostics.some((line) => /(?:does not fit|overflow|content region)/i.test(line)));
  const invocationFailed = Boolean(measurement.spawnError || strict.spawnError)
    || [measurement, strict].some((result) => result.exitCode === null && !result.timedOut)
    || [measurement, strict].some((result) => result.exitCode !== null && result.exitCode !== 0 && !overflowDiagnostic && !resourceDiagnostic);
  const status = timedOut
    ? "timeout"
    : invocationFailed
      ? "failed"
      : !validVersion
        ? "failed"
        : fit && !fit.fits
          ? "overflow"
          : fit && !resourceDiagnostic && strict.exitCode === 0 && outputExists
            ? "fit"
            : resourceDiagnostic
              ? "diagnostic"
              : "failed";
  const outputSha256 = await fileHash(strictPath);
  const measurementOutputSha256 = await fileHash(measurePath);
  if (outputExists && status !== "fit") diagnostics.push("PDF emitted despite non-fit/diagnostic status");
  if (fit && !fit.fits && strict.exitCode === 0) diagnostics.push("strict overflow compile returned success");
  if (!measurementExists && !timedOut) diagnostics.push("measurement output missing");
  const peakRssBytes = [measurement.peakRssBytes, strict.peakRssBytes].filter((value): value is number => value !== null).reduce<number | null>((max, value) => max === null ? value : Math.max(max, value), null);

  return {
    caseId: fixture.id,
    engine: "cli",
    runKind,
    engineVersion,
    status,
    expected: fixture.expected,
    ...(fit ? { fit } : {}),
    diagnostics: diagnostics.slice(0, 40),
    elapsedMs: Math.round((measurement.elapsedMs + strict.elapsedMs) * 100) / 100,
    peakRssBytes,
    ...(outputSha256 ? { outputSha256 } : {}),
    ...(measurementOutputSha256 ? { measurementOutputSha256 } : {}),
    pdfEmittedDespiteStatus: outputExists && status !== "fit",
    fetchAttempts: [],
    contentPath: join(caseRoot, "content.json"),
    ...(outputExists ? { outputPath: strictPath } : {}),
    ...(measurementExists ? { measurementPath: measurePath } : {}),
    command: [typst, ...shared, "--input", "strict=true", strictPath],
  };
}

let cachedVersion: { key: string; value: string } | undefined;
async function cliVersion(command: string, cwd: string): Promise<string> {
  const key = `${command}\u0000${cwd}`;
  if (cachedVersion?.key === key) return cachedVersion.value;
  const result = await runBounded(command, ["--version"], { cwd, timeoutMs: 10_000 });
  const value = result.spawnError ? "unknown" : result.stdout.trim() || result.stderr.trim() || "unknown";
  if (isValidCliVersion(value)) cachedVersion = { key, value };
  return value;
}

function isValidCliVersion(value: string): boolean {
  return /^typst\s+\d+\.\d+\.\d+(?:\s|$)/i.test(value.trim());
}

async function readPdfText(path: string, cwd: string): Promise<{ text: string; diagnostics: string[] }> {
  if (!(await exists(path))) return { text: "", diagnostics: [] };
  const result = await runBounded(process.env.SNC_PDFTOTEXT_BIN ?? "pdftotext", [path, "-"], { cwd, timeoutMs: 10_000 });
  return { text: result.stdout, diagnostics: diagnosticsFromProcess(result) };
}
