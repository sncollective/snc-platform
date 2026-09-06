import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import type { ProbeCase } from "./types.ts";

const fetchAttempts: string[] = [];
globalThis.fetch = (async (input: unknown) => {
  fetchAttempts.push(String(input));
  throw new Error(`WASM probe blocked fetch: ${String(input)}`);
}) as typeof fetch;

interface WorkerRequest {
  kind: "run";
  requestId: string;
  fixture: ProbeCase;
  sourcePath: string;
  contentPath: string;
  imagePath?: string;
  wasmPath: string;
  fontPaths: string[];
  outputRoot: string;
}

interface WorkerMessage {
  kind: "ready" | "result" | "fatal";
  requestId?: string;
  engineVersion?: string;
  initFetchAttempts?: string[];
  result?: Record<string, unknown>;
  error?: string;
}

function send(message: WorkerMessage): void {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function diagnosticLines(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const diagnostics = (value as { diagnostics?: unknown }).diagnostics;
  if (!Array.isArray(diagnostics)) return [];
  return diagnostics.map((diagnostic) => {
    if (typeof diagnostic === "string") return diagnostic;
    if (!diagnostic || typeof diagnostic !== "object") return String(diagnostic);
    const item = diagnostic as Record<string, unknown>;
    return [item.severity, item.path, item.message].filter(Boolean).join(": ");
  }).filter(Boolean).slice(0, 40);
}

function queryValue(value: unknown): Record<string, unknown> | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && typeof candidate === "object" ? candidate as Record<string, unknown> : null;
}

function fitFromQuery(value: unknown): { widthPt: number; heightPt: number; limitPt: number; fits: boolean } | null {
  const data = queryValue(value);
  if (!data) return null;
  const widthPt = Number(data.width);
  const heightPt = Number(data.height);
  const limitPt = Number(data.limit);
  const fits = data.fits === true || data.fits === "true";
  return [widthPt, heightPt, limitPt].every(Number.isFinite) ? { widthPt, heightPt, limitPt, fits } : null;
}

const [{ createTypstCompiler }, { loadFonts }] = await Promise.all([
  import("@myriaddreamin/typst.ts/compiler"),
  import("@myriaddreamin/typst.ts"),
]);

let compiler: ReturnType<typeof createTypstCompiler>;
let initializationVersion = "unknown";
try {
  const wasmPath = process.env.SNC_TYPST_WORKER_WASM;
  const fontPaths = JSON.parse(process.env.SNC_TYPST_WORKER_FONTS ?? "[]") as string[];
  if (!wasmPath || fontPaths.length === 0) throw new Error("worker initialization paths were not provided");
  const [wasm, ...fonts] = await Promise.all([
    readFile(wasmPath),
    ...fontPaths.map((fontPath) => readFile(fontPath)),
  ]);
  compiler = createTypstCompiler();
  await compiler.init({
    getModule: () => new Uint8Array(wasm),
    beforeBuild: [loadFonts(fonts.map((font) => new Uint8Array(font)), { assets: false, fetcher: globalThis.fetch })],
  });
  initializationVersion = "initialized";
  send({ kind: "ready", engineVersion: initializationVersion, initFetchAttempts: [...fetchAttempts] });
} catch (error) {
  send({ kind: "fatal", error: error instanceof Error ? error.stack ?? error.message : String(error), initFetchAttempts: [...fetchAttempts] });
  process.exit(1);
}

async function runRequest(request: WorkerRequest): Promise<Record<string, unknown>> {
  fetchAttempts.length = 0;
  const source = await readFile(request.sourcePath, "utf8");
  const content = await readFile(request.contentPath);
  const image = request.imagePath ? await readFile(request.imagePath).catch(() => undefined) : undefined;
  compiler.resetShadow();
  compiler.addSource("/main.typ", source);
  compiler.mapShadow("/content.json", new Uint8Array(content));
  if (image) compiler.mapShadow("/hero.svg", new Uint8Array(image));

  const outputRoot = request.outputRoot;
  await mkdir(outputRoot, { recursive: true });
  const measurementPath = `${outputRoot}/measurement.pdf`;
  const outputPath = `${outputRoot}/output.pdf`;
  await Promise.all([rm(measurementPath, { force: true }), rm(outputPath, { force: true })]);

  const started = performance.now();
  const unstrict = await compiler.runWithWorld({ mainFilePath: "/main.typ", inputs: { strict: "false" } }, async (world) => {
    const diagnostics = await world.compile({ diagnostics: "full" });
    let fit: ReturnType<typeof fitFromQuery> = null;
    let engineVersion = "unknown";
    try {
      const query = await world.query({ selector: "<probe-fit>", field: "value" });
      const metadata = queryValue(query);
      engineVersion = String(metadata?.engine ?? "unknown");
      fit = fitFromQuery(query);
    } catch (error) {
      diagnostics.diagnostics = [...(diagnostics.diagnostics ?? []), { message: `query failed: ${String(error)}` }];
    }
    let pdf: Uint8Array | undefined;
    try {
      pdf = (await world.pdf({ diagnostics: "full" })).result;
    } catch (error) {
      diagnostics.diagnostics = [...(diagnostics.diagnostics ?? []), { message: `measurement PDF failed: ${String(error)}` }];
    }
    if (pdf) await writeFile(measurementPath, pdf);
    return { fit, engineVersion, hasError: diagnostics.hasError, diagnostics: diagnosticLines(diagnostics), pdfEmitted: Boolean(pdf) };
  });

  const strict = await compiler.runWithWorld({ mainFilePath: "/main.typ", inputs: { strict: "true" } }, async (world) => {
    const diagnostics = await world.compile({ diagnostics: "full" });
    let pdf: Uint8Array | undefined;
    try {
      pdf = (await world.pdf({ diagnostics: "full" })).result;
    } catch (error) {
      diagnostics.diagnostics = [...(diagnostics.diagnostics ?? []), { message: `strict PDF failed: ${String(error)}` }];
    }
    if (pdf) await writeFile(outputPath, pdf);
    return { hasError: diagnostics.hasError, diagnostics: diagnosticLines(diagnostics), pdfEmitted: Boolean(pdf) };
  });
  const fit = unstrict.fit;
  const diagnostics = [...unstrict.diagnostics, ...strict.diagnostics].filter((value, index, all) => all.indexOf(value) === index);
  const resourceDiagnostic = diagnostics.some((line) => /unknown font|missing font|font.*not found|file not found|image/i.test(line));
  const status = fit && !fit.fits
    ? "overflow"
    : fit && !resourceDiagnostic && !strict.hasError && strict.pdfEmitted
      ? "fit"
      : "diagnostic";
  if (strict.pdfEmitted && status !== "fit") diagnostics.push("PDF emitted despite non-fit/diagnostic status");
  if (fetchAttempts.length > 0) diagnostics.push(`blocked fetch attempts: ${fetchAttempts.join(", ")}`);
  return {
    status,
    fit,
    diagnostics: diagnostics.slice(0, 40),
    compileElapsedMs: Math.round((performance.now() - started) * 100) / 100,
    measurementPdfEmitted: unstrict.pdfEmitted,
    strictPdfEmitted: strict.pdfEmitted,
    fetchAttempts: [...fetchAttempts],
    engineVersion: String(unstrict.engineVersion ?? "unknown"),
  };
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { input += chunk; void drain(); });
let draining = false;
async function drain(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    let newline = input.indexOf("\n");
    while (newline >= 0) {
      const line = input.slice(0, newline).trim();
      input = input.slice(newline + 1);
      newline = input.indexOf("\n");
      if (!line) continue;
      let request: Partial<WorkerRequest>;
      try {
        request = JSON.parse(line) as Partial<WorkerRequest>;
      } catch (error) {
        send({ kind: "fatal", error: `malformed worker request JSON: ${error instanceof Error ? error.message : String(error)}` });
        process.exitCode = 1;
        process.stdin.destroy();
        return;
      }
      try {
        if (request.kind !== "run" || typeof request.requestId !== "string") throw new Error("invalid worker request envelope");
        const result = await runRequest(request as WorkerRequest);
        send({ kind: "result", requestId: request.requestId, result });
      } catch (error) {
        send({ kind: "result", requestId: request.requestId, result: {
          status: "failed",
          diagnostics: [error instanceof Error ? error.stack ?? error.message : String(error)],
          fetchAttempts: [...fetchAttempts],
          compileElapsedMs: 0,
          measurementPdfEmitted: false,
          strictPdfEmitted: false,
          engineVersion: "unknown",
        } });
      }
    }
  } finally {
    draining = false;
  }
}
