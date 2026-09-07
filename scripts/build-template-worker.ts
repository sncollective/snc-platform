import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export interface TemplateWorkerBuildResult {
  readonly imageTag: string;
  readonly imageId: string;
  readonly baseReference: string;
  readonly baseDigest: string;
  readonly contextPath: string;
  readonly versions: Readonly<{ bun: string; python: string; typstJs: string; pdfLib: string }>;
  readonly lockSha256: string;
}

type CommandResult = Readonly<{ code: number | null; stdout: string; stderr: string }>;

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const worker = join(root, "workers", "template-render");
const run = async (command: string, args: readonly string[], cwd = root): Promise<CommandResult> => new Promise((resolveResult) => {
  const child = spawn(command, [...args], { cwd, env: { PATH: process.env.PATH ?? "/usr/bin:/bin" }, stdio: ["ignore", "pipe", "pipe"] });
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
  child.once("error", (error) => resolveResult({ code: null, stdout: "", stderr: error.message }));
  child.once("close", (code) => resolveResult({ code, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") }));
});

const oneLineJson = <T>(text: string): T => {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length !== 1) throw new Error("Docker returned non-single-line JSON");
  return JSON.parse(lines[0] as string) as T;
};

const resolveBase = async (): Promise<{ reference: string; digest: string }> => {
  const base = "python:3.12-slim-bookworm";
  let inspected = await run("docker", ["image", "inspect", "--format", "{{json .}}", base]);
  if (inspected.code !== 0) {
    const pulled = await run("docker", ["pull", base]);
    if (pulled.code !== 0) throw new Error(`Cannot provision digest-pinned base image: ${pulled.stderr.slice(0, 512)}`);
    inspected = await run("docker", ["image", "inspect", "--format", "{{json .}}", base]);
  }
  if (inspected.code !== 0) throw new Error(`Cannot inspect base image: ${inspected.stderr.slice(0, 512)}`);
  const image = oneLineJson<{ Id?: unknown; RepoDigests?: unknown }>(inspected.stdout);
  const repoDigests = Array.isArray(image.RepoDigests) ? image.RepoDigests.filter((value): value is string => typeof value === "string" && value.startsWith(`${base.split(":")[0]}@sha256:`)) : [];
  const digest = repoDigests[0]?.split("@")[1];
  if (typeof digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(digest)) throw new Error("Base image did not expose a real repository digest");
  return { reference: `${base}@${digest}`, digest };
};

export const buildTemplateWorker = async (options: { readonly tag?: string } = {}): Promise<TemplateWorkerBuildResult> => {
  const base = await resolveBase();
  const context = await mkdtemp(join(tmpdir(), "snc-template-worker-build-"));
  try {
    // This is a fresh, explicit allowlist. Never pass the repository as Docker context.
    for (const relative of ["Dockerfile", ".dockerignore", "package.json", "bun.lock", "src/supervisor.py", "src/probe-worker.py", "src/pdf-inspection-probe.ts", "src/typst-worker.ts", "src/typst-wrapper.typ"]) {
      const source = join(worker, relative);
      const destination = join(context, relative);
      await cp(source, destination, { recursive: false });
    }
    // Bundle the artifact owner's inspector and its narrow dependency closure
    // into the image. Copying the API TypeScript source is not a bundle: its
    // @snc/shared and service-relative imports do not exist in the worker.
    // Bun's bundler preserves the inspector implementation while making the
    // worker artifact self-contained (including pdf-lib and the required
    // schema/error definitions), so no host/API parser can be reached at render time.
    const inspector = join(root, "apps", "api", "src", "services", "template-pdf-inspection.ts");
    const inspectorBundle = join(context, "template-pdf-inspection.bundle.js");
    const bundled = await run("bun", ["build", inspector, `--outfile=${inspectorBundle}`, "--target=bun", "--format=esm"], root);
    if (bundled.code !== 0) throw new Error(`PDF inspector bundle failed: ${bundled.stderr.slice(-2048)}`);
    await writeFile(join(context, "ALLOWLIST.txt"), [
      "Dockerfile", ".dockerignore", "package.json", "bun.lock", "src/supervisor.py", "src/probe-worker.py", "src/pdf-inspection-probe.ts", "src/typst-worker.ts", "src/typst-wrapper.typ", "template-pdf-inspection.bundle.js",
    ].join("\n") + "\n", { mode: 0o444 });
    const bundledInspector = await readFile(inspectorBundle, "utf8");
    if (!bundledInspector.includes("inspectTemplatePdf") || bundledInspector.includes("@snc/shared")) {
      throw new Error("PDF inspector bundle is not self-contained");
    }
    const tag = options.tag ?? `snc-template-worker:provision-${Date.now().toString(36)}`;
    const build = await run("docker", ["build", "--no-cache", "--pull=false", "--build-arg", `BASE_IMAGE=${base.reference}`, "--build-arg", "BUN_VERSION=1.3.12", "--tag", tag, context]);
    if (build.code !== 0) throw new Error(`Template worker build failed: ${build.stderr.slice(-2048)}`);
    const inspected = await run("docker", ["image", "inspect", "--format", "{{json .}}", tag]);
    if (inspected.code !== 0) throw new Error(`Template worker result could not be inspected: ${inspected.stderr.slice(0, 512)}`);
    const image = oneLineJson<{ Id?: unknown }>(inspected.stdout);
    if (typeof image.Id !== "string" || !/^sha256:[a-f0-9]{64}$/.test(image.Id)) throw new Error("Template worker did not return a config ID");
    const lockBytes = await readFile(join(context, "bun.lock"));
    const result: TemplateWorkerBuildResult = {
      imageTag: tag,
      imageId: image.Id,
      baseReference: base.reference,
      baseDigest: base.digest,
      contextPath: context,
      versions: { bun: "1.3.12", python: "3.12", typstJs: "0.7.0", pdfLib: "1.17.1" },
      lockSha256: createHash("sha256").update(lockBytes).digest("hex"),
    };
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return result;
  } catch (error) {
    await rm(context, { recursive: true, force: true });
    throw error;
  }
};

if (import.meta.main) {
  buildTemplateWorker().then(() => undefined).catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Template worker build failed"}\n`);
    process.exitCode = 1;
  });
}
