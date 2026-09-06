import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runCancellationProbe } from "./cancellation.ts";
import { probeCases, getProbeCase } from "./cases.ts";
import { runCliCase } from "./cli.ts";
import { relativePath, sha256File, stableBoolean, writeJson } from "./evidence.ts";
import { runWasmCases } from "./wasm.ts";
import type { CancellationObservation, ProbeReceipt, ProbeResult, RepeatComparison } from "./types.ts";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtureRoot = join(packageRoot, "fixtures");
const wasmPath = join(packageRoot, "node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm");
const fontPaths = [
  join(fixtureRoot, "fonts/LiberationSans-Regular.ttf"),
  join(fixtureRoot, "fonts/LiberationSans-Bold.ttf"),
];

export interface ProbeOptions {
  outputRoot?: string;
  caseIds?: string[];
  repeats?: number;
}

async function copyCaseFixture(fixture: (typeof probeCases)[number], destination: string): Promise<void> {
  await mkdir(destination, { recursive: true });
  await cp(join(fixtureRoot, "press.typ"), join(destination, "press.typ"));
  await cp(join(fixtureRoot, "hero.svg"), join(destination, "hero.svg"));
  await cp(join(fixtureRoot, "fonts"), join(destination, "fonts"), { recursive: true });
  await writeFile(join(destination, "content.json"), JSON.stringify(fixture.content, null, 2) + "\n");
}

async function inspectPdf(result: ProbeResult, packageRootForPaths: string): Promise<void> {
  if (!result.outputPath) return;
  const pdfInfo = await import("./pdf-tools.ts").then((tools) => tools.inspectPdf(result.outputPath!, packageRootForPaths));
  if (pdfInfo.textSha256) result.textSha256 = pdfInfo.textSha256;
  if (pdfInfo.rasterSha256) result.rasterSha256 = pdfInfo.rasterSha256;
  if (pdfInfo.diagnostics.length > 0) result.diagnostics.push(...pdfInfo.diagnostics);
}

function compareRepeats(results: ProbeResult[]): RepeatComparison[] {
  const comparisons: RepeatComparison[] = [];
  for (const engine of ["cli", "bun-wasm"] as const) {
    for (const caseId of probeCases.map((fixture) => fixture.id)) {
      const runs = results.filter((result) => result.engine === engine && result.caseId === caseId);
      if (runs.length === 0) continue;
      comparisons.push({
        engine,
        caseId,
        runs: runs.length,
        runKinds: runs.map((run) => run.runKind),
        byteStable: stableBoolean(runs.map((run) => run.outputSha256)),
        normalizedStable: stableBoolean(runs.map((run) => run.textSha256)),
        rasterStable: stableBoolean(runs.map((run) => run.rasterSha256)),
        statuses: runs.map((run) => run.status),
      });
    }
  }
  return comparisons;
}

async function hashes(outputRoot: string, selected: typeof probeCases): Promise<Record<string, string>> {
  const entries: Array<[string, string]> = [
    ["fixtures/press.typ", join(fixtureRoot, "press.typ")],
    ["fixtures/content.json", join(fixtureRoot, "content.json")],
    ["fixtures/hero.svg", join(fixtureRoot, "hero.svg")],
    ["src/cases.ts", join(packageRoot, "src/cases.ts")],
    ["fixtures/fonts/LiberationSans-Regular.ttf", fontPaths[0]!],
    ["fixtures/fonts/LiberationSans-Bold.ttf", fontPaths[1]!],
    ["fixtures/fonts/LICENSE.txt", join(fixtureRoot, "fonts/LICENSE.txt")],
    ["package.json", join(packageRoot, "package.json")],
    ["bun.lock", join(packageRoot, "bun.lock")],
    ["node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm", wasmPath],
  ];
  for (const fixture of selected) {
    const path = join(outputRoot, "inputs", fixture.id, "content.json");
    entries.push([relativePath(packageRoot, path), path]);
  }
  return Object.fromEntries(await Promise.all(entries.map(async ([label, path]) => [label, await sha256File(path)])));
}

async function cliVersion(): Promise<string> {
  const result = await import("./process.ts").then(({ runBounded }) => runBounded(process.env.SNC_TYPST_BIN ?? "typst", ["--version"], { cwd: packageRoot, timeoutMs: 10_000 }));
  return result.spawnError ? "unknown" : result.stdout.trim() || result.stderr.trim() || "unknown";
}

export async function runProbe(options: ProbeOptions = {}): Promise<{ receipt: ProbeReceipt; receiptPath: string }> {
  const repeatCount = Math.max(2, Math.min(3, options.repeats ?? 2));
  const selected = options.caseIds?.map(getProbeCase) ?? probeCases;
  const runId = new Date().toISOString().replaceAll(/[:.]/g, "-");
  const outputRoot = options.outputRoot ? resolve(options.outputRoot) : join(packageRoot, "results", runId);
  await mkdir(outputRoot, { recursive: true });
  const results: ProbeResult[] = [];
  for (const fixture of selected) {
    const caseRoot = join(outputRoot, "inputs", fixture.id);
    await copyCaseFixture(fixture, caseRoot);
    for (let repeat = 0; repeat < repeatCount; repeat += 1) {
      results.push(await runCliCase({
        fixture,
        packageRoot,
        caseRoot,
        outputRoot: join(outputRoot, "cli", fixture.id, `repeat-${repeat + 1}`),
        runKind: "cold",
      }));
    }
    results.push(...await runWasmCases({
      fixture,
      packageRoot,
      workerPath: join(packageRoot, "src/wasm-worker.ts"),
      wasmPath,
      fontPaths,
      caseRoot,
      outputRoot: join(outputRoot, "bun-wasm", fixture.id),
      repeats: repeatCount,
    }));
  }
  for (const result of results) await inspectPdf(result, packageRoot);
  for (const result of results) {
    if (result.status !== result.expected) result.diagnostics.push(`expected ${result.expected}, observed ${result.status}`);
    if (result.expected === "overflow" && result.pdfEmittedDespiteStatus) result.diagnostics.push("strict overflow output must not be treated as a published success");
  }
  const cancellation = await runCancellationProbe({
    packageRoot,
    workerPath: join(packageRoot, "src/wasm-stress-child.ts"),
    wasmPath,
    fontPaths,
  });
  const receipt: ProbeReceipt = {
    generatedAt: new Date().toISOString(),
    packageRoot: "scripts/experiments/press-templates/typst",
    cliVersion: await cliVersion(),
    wasmVersion: results.find((result) => result.engine === "bun-wasm")?.engineVersion ?? "unknown",
    packageVersions: {
      "@myriaddreamin/typst.ts": "0.7.0",
      "@myriaddreamin/typst-ts-web-compiler": "0.7.0",
      "@myriaddreamin/typst-ts-renderer": "0.7.0",
      "typst-embedded-in-wasm": "0.14.2 (observed)",
      "typst-cli": "0.15.0 (observed)",
    },
    hashes: await hashes(outputRoot, selected),
    results: results.map((result) => ({
      ...result,
      diagnostics: result.diagnostics.map((line) => line.replaceAll(packageRoot, "<package-root>")),
      ...(result.outputPath ? { outputPath: relativePath(packageRoot, result.outputPath) } : {}),
      ...(result.measurementPath ? { measurementPath: relativePath(packageRoot, result.measurementPath) } : {}),
      ...(result.contentPath ? { contentPath: relativePath(packageRoot, result.contentPath) } : {}),
      ...(result.command ? { command: result.command.map((part) => part.startsWith(packageRoot) ? relativePath(packageRoot, part) : part) } : {}),
    })),
    repeats: compareRepeats(results),
    cancellation,
    limitations: [
      "The CLI is Typst 0.15.0 while the pinned WASM package embeds Typst 0.14.2; cross-version differences are observations, not Bun-only effects.",
      "The fetch tripwire observes selected WASM initialization and fixture execution only; it is not a sandbox for arbitrary untrusted JavaScript or a claim that package installation has no network.",
      "RSS is a best-effort /proc VmRSS maximum sample; null would mean the host did not expose a sample, not zero memory.",
      "Synthetic fixtures establish mechanics only. They do not certify the real campaign press kit, print conformance, cancellation safety, or production admission.",
      "The cancellation probe loads the same pinned WASM and local fonts, queries sys.version, and applies a 10-second lifecycle bound plus a 300ms compile bound; it observes owned-process termination, not safe cancellation of an in-process Promise.",
      "Strict CLI and WASM runs are separate invocations using the same case content; the unstrict pass exists to observe measured overflow before strict rejection.",
    ],
  };
  const receiptPath = join(outputRoot, "receipt.json");
  await writeJson(receiptPath, receipt);
  return { receipt, receiptPath };
}

if (import.meta.main) {
  const caseFlag = process.argv.find((value) => value.startsWith("--cases="));
  const repeatFlag = process.argv.find((value) => value.startsWith("--repeats="));
  const caseIds = caseFlag?.slice("--cases=".length).split(",").filter(Boolean);
  const repeats = repeatFlag ? Number(repeatFlag.slice("--repeats=".length)) : undefined;
  const { receipt, receiptPath } = await runProbe({ caseIds, repeats });
  const mismatches = receipt.results.filter((result) => result.status !== result.expected);
  console.log(JSON.stringify({ receiptPath, cases: receipt.results.length, mismatches: mismatches.length, cancellation: receipt.cancellation }, null, 2));
  if (mismatches.length > 0) process.exitCode = 1;
}
