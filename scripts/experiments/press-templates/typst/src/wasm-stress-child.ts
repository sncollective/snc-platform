import { readFile } from "node:fs/promises";

type StressMessage = Record<string, unknown>;

const fetchAttempts: string[] = [];
globalThis.fetch = (async (input: unknown) => {
  fetchAttempts.push(String(input));
  throw new Error(`WASM stress probe blocked fetch: ${String(input)}`);
}) as typeof fetch;

function send(message: StressMessage): void {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function diagnostics(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const values = (value as { diagnostics?: unknown }).diagnostics;
  if (!Array.isArray(values)) return [];
  return values.map((item) => {
    if (typeof item === "string") return item;
    if (!item || typeof item !== "object") return String(item);
    const diagnostic = item as Record<string, unknown>;
    return [diagnostic.severity, diagnostic.path, diagnostic.message].filter(Boolean).join(": ");
  }).filter(Boolean).slice(0, 20);
}

function firstQuery(value: unknown): Record<string, unknown> | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && typeof candidate === "object" ? candidate as Record<string, unknown> : null;
}

const [{ createTypstCompiler }, { loadFonts }] = await Promise.all([
  import("@myriaddreamin/typst.ts/compiler"),
  import("@myriaddreamin/typst.ts"),
]);

try {
  const wasmPath = process.env.SNC_TYPST_WORKER_WASM;
  const fontPaths = JSON.parse(process.env.SNC_TYPST_WORKER_FONTS ?? "[]") as string[];
  if (!wasmPath || fontPaths.length !== 2) throw new Error("stress probe requires local WASM and two local fonts");
  const [wasm, ...fonts] = await Promise.all([readFile(wasmPath), ...fontPaths.map((path) => readFile(path))]);
  const compiler = createTypstCompiler();
  await compiler.init({
    getModule: () => new Uint8Array(wasm),
    beforeBuild: [loadFonts(fonts.map((font) => new Uint8Array(font)), { assets: false, fetcher: globalThis.fetch })],
  });

  compiler.addSource("/version.typ", '#metadata(str(sys.version)) <probe-version>\n');
  const version = await compiler.runWithWorld({ mainFilePath: "/version.typ", inputs: {} }, async (world) => {
    const compiled = await world.compile({ diagnostics: "full" });
    const query = await world.query({ selector: "<probe-version>", field: "value" });
    return { compiled, query };
  });
  const versionValue = firstQuery(version.query);
  const engineVersion = String(versionValue ?? (Array.isArray(version.query) ? version.query[0] : version.query) ?? "unknown");
  const initMs = Math.round(performance.now() * 100) / 100;
  let compiling = false;
  let beforeCount = 0;
  let duringCount = 0;
  const heartbeat = setInterval(() => {
    if (compiling) duringCount += 1;
    else beforeCount += 1;
    send({ kind: "HEARTBEAT", phase: compiling ? "during-compile" : "before-compile", count: compiling ? duringCount : beforeCount, atMs: Math.round(performance.now() * 100) / 100 });
  }, 25);
  send({ kind: "READY", engineVersion, postInitMs: initMs, fetchAttempts: [...fetchAttempts] });
  await new Promise((resolve) => setTimeout(resolve, 125));

  compiler.addSource("/stress.typ", '#let run = sys.inputs.at("stress", default: "true")\n#let n = 0\n#while run == "true" { n += 1 }\n');
  compiling = true;
  const compileStartMs = Math.round(performance.now() * 100) / 100;
  send({ kind: "COMPILE_START", atMs: compileStartMs });
  try {
    const result = await compiler.runWithWorld({ mainFilePath: "/stress.typ", inputs: { stress: "true" } }, async (world) => world.compile({ diagnostics: "full" }));
    send({ kind: "COMPILE_COMPLETE", atMs: Math.round(performance.now() * 100) / 100, hasError: result.hasError, diagnostics: diagnostics(result), heartbeatBefore: beforeCount, heartbeatDuring: duringCount });
  } catch (error) {
    send({ kind: "COMPILE_COMPLETE", atMs: Math.round(performance.now() * 100) / 100, hasError: true, diagnostics: [error instanceof Error ? error.message : String(error)], heartbeatBefore: beforeCount, heartbeatDuring: duringCount });
  } finally {
    compiling = false;
    clearInterval(heartbeat);
  }
  send({ kind: "DONE", heartbeatBefore: beforeCount, heartbeatDuring: duringCount });
} catch (error) {
  send({ kind: "FATAL", error: error instanceof Error ? error.stack ?? error.message : String(error), fetchAttempts: [...fetchAttempts] });
  process.exitCode = 1;
}
