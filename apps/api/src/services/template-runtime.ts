import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

import {
  TemplateExecutionProfileSchema,
  TemplateRenderReportSchema,
  err,
  ok,
} from "@snc/shared";
import type {
  Result,
  TemplateExecutionProfile,
  TemplateRenderRequirements,
} from "@snc/shared";

import type { AdmittedTemplatePackage } from "./template-admission.js";
import { TemplateArtifactError } from "./template-artifact-error.js";
import {
  TemplateRuntimeConfigSchema,
  TemplateRuntimeImageReferenceSchema,
  TemplateRuntimeProofSchema,
  TemplateWorkerCaptureSchema,
  TemplateWorkerFrameHeaderSchema,
  TemplateWorkerInputSchema,
  TemplatePageRequestSchema,
  type TemplateRuntimeConfig,
  type TemplateRuntimeImageReference,
  type TemplateRuntimeProof,
  type TemplateWorkerCapture,
  type TemplateWorkerFrameHeader,
  type TemplateWorkerInput,
  type TemplateRuntimeFailure,
} from "./template-worker-protocol.js";

const PROFILE: TemplateExecutionProfile = Object.freeze({
  id: "typst-docker-cgroup2",
  guarantees: ["hard-cpu", "hard-memory", "process-tree-cancellation", "no-network", "package-root-only"] as TemplateExecutionProfile["guarantees"],
  limits: {
    wallMs: 30_000,
    concurrency: 1,
    memoryBytes: 512 * 1024 * 1024,
    maxOutputBytes: 16 * 1024 * 1024,
    maxPdfPages: 1,
    cpuMs: null,
    cpuQuota: { quotaMicros: 100_000, periodMicros: 100_000 },
  },
});

const DOCKER = "docker";
const COMMAND_TIMEOUT_MS = 5_000;
const CLEANUP_TIMEOUT_MS = 10_000;
const STDERR_LIMIT = 64 * 1024;
const FRAME_HEADER_LIMIT = 256 * 1024;
const PDF_LIMIT = 16 * 1024 * 1024;
const ENGINE_VERSION = "0.14.2";
const PYTHON_PATH = "/usr/local/bin/python3";
const RUNNER_PATH = "/opt/template-render/src/supervisor.py";
const PROBE_PATH = "/opt/template-render/src/probe-worker.py";
const ARCHITECTURES: Record<string, string> = { x64: "amd64", arm64: "arm64", arm: "arm", ia32: "386" };

export { PROFILE as TEMPLATE_RUNTIME_PROFILE };

const asFailure = (
  reason: ConstructorParameters<typeof TemplateArtifactError>[0],
  message: string,
): Result<never, TemplateArtifactError> => err(new TemplateArtifactError(reason, message));

const adapterUnavailable = (message: string): Result<never, TemplateArtifactError> => asFailure("ADAPTER_UNAVAILABLE", message);
const digestBytes = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const digestImage = (value: string): boolean => /^sha256:[a-f0-9]{64}$/.test(value);
const controlledEnv = (): NodeJS.ProcessEnv => ({ PATH: "/usr/local/bin:/usr/bin:/bin", LANG: "C.UTF-8", TZ: "UTC", HOME: "/tmp" });

interface DockerImageInspect {
  readonly Id?: unknown;
  readonly RepoDigests?: unknown;
  readonly Architecture?: unknown;
  readonly Os?: unknown;
}
interface DockerContainerInspect {
  readonly Id?: unknown;
  readonly Image?: unknown;
  readonly Config?: { readonly Labels?: unknown };
  readonly State?: { readonly Status?: unknown; readonly Running?: unknown };
}
interface DockerInfo {
  readonly ID?: unknown;
  readonly ServerVersion?: unknown;
  readonly KernelVersion?: unknown;
  readonly Architecture?: unknown;
}
interface CommandResult {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: Uint8Array;
  readonly stderr: Uint8Array;
  readonly timedOut: boolean;
}

const boundedMessage = (bytes: Uint8Array): string => {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 512);
};

const runCommand = async (args: readonly string[], timeoutMs: number, maxStdout = 1024 * 1024): Promise<CommandResult> => {
  let child: ChildProcessWithoutNullStreams;
  try {
    child = spawn(DOCKER, [...args], { env: controlledEnv(), stdio: ["pipe", "pipe", "pipe"] });
  } catch {
    return { code: null, signal: null, stdout: new Uint8Array(), stderr: new TextEncoder().encode("spawn failed"), timedOut: false };
  }
  const out: Buffer[] = [];
  const error: Buffer[] = [];
  let outBytes = 0;
  let errorBytes = 0;
  let flood = false;
  child.stdout.on("data", (chunk: Buffer | string) => {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    outBytes += bytes.byteLength;
    if (outBytes <= maxStdout) out.push(bytes);
    else flood = true;
  });
  child.stderr.on("data", (chunk: Buffer | string) => {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    errorBytes += bytes.byteLength;
    if (errorBytes <= STDERR_LIMIT) error.push(bytes);
    else flood = true;
  });
  const result = await new Promise<CommandResult>((resolveResult) => {
    let finished = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      if (finished) return;
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!finished) child.kill("SIGKILL");
      }, 250).unref();
    }, timeoutMs);
    const finish = (code: number | null, signal: NodeJS.Signals | null): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolveResult({ code, signal, stdout: Buffer.concat(out), stderr: Buffer.concat(error), timedOut });
    };
    child.once("error", () => finish(null, null));
    child.once("close", (code, signal) => finish(code, signal));
  });
  return flood ? { ...result, timedOut: true, stderr: new TextEncoder().encode("bounded docker output exceeded") } : result;
};

const parseJson = <T>(bytes: Uint8Array): T | null => {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as T;
  } catch {
    return null;
  }
};

const parseSingleJson = <T>(bytes: Uint8Array): T | null => {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes).trim();
  const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
  return lines.length === 1 ? parseJson<T>(new TextEncoder().encode(lines[0] as string)) : null;
};

const imageReference = (value: unknown): TemplateRuntimeImageReference | null => {
  const parsed = TemplateRuntimeImageReferenceSchema.safeParse(value);
  if (!parsed.success) return null;
  if (parsed.data.kind === "repository-digest") {
    const [repository, digest] = parsed.data.reference.split("@");
    if (!repository || !digest || repository.includes(":")) {
      // A registry port is permitted only in the hostname component.
      const at = parsed.data.reference.lastIndexOf("@");
      const name = at < 0 ? "" : parsed.data.reference.slice(0, at);
      const parts = name.split("/");
      if (parts.length < 2 || !/^\[[0-9a-f:]+\]|^[a-z0-9.-]+:\d+$/.test(parts[0] ?? "")) return null;
      if (parts.slice(1).some((part) => part.includes(":"))) return null;
    }
  }
  return parsed.data;
};

const safeSlot = (deploymentId: string): string => `snc-template-${deploymentId}`;
const token = (): string => randomBytes(24).toString("hex");
const labelValue = (value: string): string => value.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 96);

const inspectImage = async (reference: TemplateRuntimeImageReference): Promise<Result<{ imageId: string; inspection: DockerImageInspect }, TemplateArtifactError>> => {
  const result = await runCommand(["image", "inspect", "--format", "{{json .}}", reference.kind === "local-image-id" ? reference.imageId : reference.reference], COMMAND_TIMEOUT_MS);
  if (result.code !== 0 || result.timedOut) return adapterUnavailable(`Immutable worker image inspection failed: ${boundedMessage(result.stderr)}`);
  const inspection = parseSingleJson<DockerImageInspect>(result.stdout);
  if (!inspection || typeof inspection.Id !== "string" || !digestImage(inspection.Id)) return adapterUnavailable("Docker did not return a valid worker config identity");
  if (reference.kind === "local-image-id") {
    if (inspection.Id !== reference.imageId) return adapterUnavailable("Local worker image config identity does not match the selected image ID");
  } else {
    if (!Array.isArray(inspection.RepoDigests) || !inspection.RepoDigests.includes(reference.reference)) return adapterUnavailable("Worker repository digest is not present in Docker inspection");
  }
  if (inspection.Os !== undefined && inspection.Os !== "linux") return adapterUnavailable("Worker image is not a Linux image");
  const expectedArch = ARCHITECTURES[process.arch] ?? process.arch;
  if (inspection.Architecture !== undefined && inspection.Architecture !== expectedArch) return adapterUnavailable("Worker image architecture does not match the API host");
  return ok({ imageId: inspection.Id, inspection });
};

const inspectDaemon = async (): Promise<Result<DockerInfo, TemplateArtifactError>> => {
  const result = await runCommand(["info", "--format", "{{json .}}"], COMMAND_TIMEOUT_MS);
  if (result.code !== 0 || result.timedOut) return adapterUnavailable(`Docker daemon inspection failed: ${boundedMessage(result.stderr)}`);
  const info = parseSingleJson<DockerInfo>(result.stdout);
  if (!info || typeof info.ID !== "string" || typeof info.ServerVersion !== "string" || typeof info.KernelVersion !== "string") return adapterUnavailable("Docker daemon identity is incomplete");
  return ok(info);
};

const ensurePrivateDirectory = async (path: string): Promise<void> => {
  await mkdir(path, { recursive: true, mode: 0o700 });
  await chmod(path, 0o700);
  const details = await stat(path);
  if (!details.isDirectory() || (details.mode & 0o7777) !== 0o700) throw new Error("private directory is not 0700");
};

const relaxTree = async (root: string): Promise<void> => {
  const { readdir } = await import("node:fs/promises");
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const child = join(root, entry.name);
    if (entry.isDirectory()) await relaxTree(child);
    await chmod(child, entry.isDirectory() ? 0o700 : 0o600);
  }
  await chmod(root, 0o700);
};

const freezeTree = async (root: string): Promise<void> => {
  const entries = await import("node:fs/promises").then(({ readdir }) => readdir(root, { withFileTypes: true }));
  for (const entry of entries) {
    const child = join(root, entry.name);
    if (entry.isDirectory()) {
      await freezeTree(child);
      await chmod(child, 0o555);
    } else if (entry.isFile()) {
      await chmod(child, 0o444);
    } else throw new Error("staging tree contains a non-regular entry");
  }
  await chmod(root, 0o555);
};

const stageSnapshot = async (root: string, input: TemplateWorkerInput, admitted: AdmittedTemplatePackage, id: string): Promise<string> => {
  await ensurePrivateDirectory(root);
  const jobDirectory = join(root, "jobs", id);
  const inputDirectory = join(jobDirectory, "input");
  await ensurePrivateDirectory(jobDirectory);
  await ensurePrivateDirectory(inputDirectory);
  const inventory = admitted.assetSnapshot.assets.map((asset) => ({ id: asset.id, path: asset.path, kind: asset.kind, sha256: asset.sha256, byteLength: asset.byteLength, provenance: asset.provenance }));
  // The descriptor is controller-owned metadata, not package input. The worker
  // gates it before adding any admitted source to the compiler; asset bytes are
  // still independently verified inside the worker.
  await writeFile(join(inputDirectory, "inventory.json"), JSON.stringify({ input, descriptor: admitted.descriptor, packageDigest: admitted.digest, assets: inventory }), { mode: 0o400 });
  for (const asset of admitted.assetSnapshot.assets) {
    const content = admitted.readAsset(asset.id);
    if (!content.ok) throw new Error("admitted asset disappeared");
    const output = join(inputDirectory, ...posix.normalize(asset.path).split("/"));
    if (!output.startsWith(`${inputDirectory}/`)) throw new Error("asset path escaped staging");
    await ensurePrivateDirectory(dirname(output));
    await writeFile(output, content.value, { mode: 0o400 });
  }
  await freezeTree(inputDirectory);
  return inputDirectory;
};

const journalPath = (jobRoot: string, deploymentId: string): string => join(jobRoot, `.template-runtime-${labelValue(deploymentId)}.journal.json`);
type Journal = Readonly<{ token: string; containerName: string; staging: string; createdAt: string; status: "creating" | "running" | "cleanup-pending" }>;

const writeJournal = async (path: string, journal: Journal): Promise<void> => {
  await writeFile(path, JSON.stringify(journal), { mode: 0o600 });
};

const removeJournal = async (path: string): Promise<void> => { await rm(path, { force: true }); };

const reconcileJournal = async (path: string, imageId: string, jobRoot: string, expectedContainerName: string): Promise<Result<void, TemplateArtifactError>> => {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return ok(undefined);
    return adapterUnavailable("Runtime journal could not be read; operator recovery is required");
  }
  const journal = parseJson<Journal>(new TextEncoder().encode(raw));
  if (!journal || typeof journal.containerName !== "string" || typeof journal.staging !== "string" || typeof journal.token !== "string" || journal.containerName !== expectedContainerName || !/^[a-f0-9]{48}$/.test(journal.token) || !journal.staging.startsWith(`${resolve(jobRoot, "jobs")}/`) || resolve(journal.staging) !== journal.staging || !resolve(journal.staging).startsWith(`${resolve(jobRoot, "jobs")}/`)) return adapterUnavailable("Runtime journal is malformed; operator recovery is required");
  const inspected = await inspectContainer(journal.containerName);
  if (!inspected.ok) {
    if (inspected.error.message.toLowerCase().includes("not found") || inspected.error.message.toLowerCase().includes("no such")) {
      await relaxTree(dirname(journal.staging)).catch(() => undefined);
      await rm(dirname(journal.staging), { recursive: true, force: true }).catch(() => undefined);
      await removeJournal(path);
      return ok(undefined);
    }
    return inspected;
  }
  if (inspected.value.Image !== imageId) return adapterUnavailable("Runtime journal points at a container with a different image");
  if (inspected.value.State?.Running === true) return adapterUnavailable("A previous template runtime container is still running; operator recovery is required");
  const cleanup = await cleanupContainer(journal.containerName, imageId, journal.token);
  if (!cleanup.ok) return cleanup;
  await relaxTree(dirname(journal.staging)).catch(() => undefined);
  await rm(dirname(journal.staging), { recursive: true, force: true }).catch(() => undefined);
  await removeJournal(path);
  return ok(undefined);
};

const dockerCreateArgs = (imageId: string, containerName: string, staging: string, tokenLabel: string): string[] => [
  "create", "--pull=never", "--name", containerName,
  "--label", `snc.template-runtime=true`, "--label", `snc.template-token=${tokenLabel}`,
  "--user", "65532:65532", "--security-opt", "no-new-privileges:true", "--cap-drop", "ALL",
  // Docker's default PID/IPC modes are private; the daemon rejects a literal
  // `private` value, so omit the flags rather than accidentally requesting host.
  // Docker's default seccomp profile is selected by omission; unconfined is never requested.
  "--read-only", "--network", "none",
  "--pids-limit", "64", "--memory", "536870912", "--memory-swap", "536870912",
  "--cpu-period", "100000", "--cpu-quota", "100000", "--restart", "no", "--init=false",
  "--log-driver", "none", "--env", "PATH=/usr/local/bin:/usr/bin:/bin", "--env", "LANG=C.UTF-8", "--env", "TZ=UTC", "--env", "HOME=/tmp",
  "--mount", `type=bind,src=${staging},dst=/input,readonly,bind-propagation=rprivate`,
  "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=67108864,uid=65532,gid=65532,mode=700",
  "--tmpfs", "/output:rw,noexec,nosuid,nodev,size=20971520,uid=65532,gid=65532,mode=700",
  imageId, RUNNER_PATH,
];

const inspectContainer = async (containerName: string): Promise<Result<DockerContainerInspect, TemplateArtifactError>> => {
  const result = await runCommand(["container", "inspect", "--format", "{{json .}}", containerName], COMMAND_TIMEOUT_MS);
  if (result.code !== 0 || result.timedOut) return adapterUnavailable(`Owned container inspection failed: ${boundedMessage(result.stderr)}`);
  const inspection = parseSingleJson<DockerContainerInspect>(result.stdout);
  return inspection ? ok(inspection) : adapterUnavailable("Docker returned an invalid container inspection");
};

const cleanupContainer = async (containerName: string, imageId: string, expectedToken?: string): Promise<Result<void, TemplateArtifactError>> => {
  const inspected = await inspectContainer(containerName);
  if (!inspected.ok) {
    // Not-found is an already-clean state; all other daemon failures stay quarantined.
    const text = inspected.error.message.toLowerCase();
    return text.includes("no such") || text.includes("not found") ? ok(undefined) : inspected;
  }
  if (inspected.value.Image !== imageId) return adapterUnavailable("Owned container image identity changed during cleanup");
  if (expectedToken !== undefined) {
    const labels = inspected.value.Config?.Labels;
    if (typeof labels !== "object" || labels === null || (labels as Record<string, unknown>)["snc.template-token"] !== expectedToken) return adapterUnavailable("Owned container token does not match during cleanup");
  }
  const kill = await runCommand(["container", "kill", "--signal", "KILL", containerName], CLEANUP_TIMEOUT_MS);
  if (kill.code !== 0 && !boundedMessage(kill.stderr).toLowerCase().includes("not running")) return adapterUnavailable(`Owned container could not be killed: ${boundedMessage(kill.stderr)}`);
  const wait = await runCommand(["container", "wait", containerName], CLEANUP_TIMEOUT_MS);
  if (wait.code !== 0) return adapterUnavailable(`Owned container could not be awaited: ${boundedMessage(wait.stderr)}`);
  const remove = await runCommand(["container", "rm", "--force", containerName], CLEANUP_TIMEOUT_MS);
  if (remove.code !== 0) return adapterUnavailable(`Owned container could not be removed: ${boundedMessage(remove.stderr)}`);
  return ok(undefined);
};

const readFrame = async (child: ChildProcessWithoutNullStreams, expectedJobId: string, expectedImageId: string): Promise<Result<TemplateWorkerCapture, TemplateArtifactError>> => {
  const chunks: Buffer[] = [];
  let stderrBytes = 0;
  let total = 0;
  child.stderr.on("data", (chunk: Buffer | string) => { stderrBytes += Buffer.byteLength(chunk); });
  const ended = await new Promise<{ readonly stdout: Buffer; readonly code: number | null }>((resolveResult, reject) => {
    child.stdout.on("data", (chunk: Buffer | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += bytes.byteLength;
      if (total <= FRAME_HEADER_LIMIT + PDF_LIMIT + 4) chunks.push(bytes);
      else reject(new Error("worker protocol output exceeded bound"));
    });
    child.once("error", reject);
    child.once("close", (code) => resolveResult({ stdout: Buffer.concat(chunks), code }));
  }).catch(() => null);
  if (!ended || stderrBytes > STDERR_LIMIT) return asFailure("RENDER_FAILED", "Worker protocol output was incomplete or unbounded");
  const stdout = ended.stdout;
  if (stdout.byteLength < 4) return asFailure("RENDER_FAILED", "Worker protocol frame is truncated");
  const headerLength = stdout.readUInt32BE(0);
  if (headerLength < 2 || headerLength > FRAME_HEADER_LIMIT || stdout.byteLength < 4 + headerLength) return asFailure("RENDER_FAILED", "Worker protocol header is invalid");
  const headerBytes = stdout.subarray(4, 4 + headerLength);
  const parsed = TemplateWorkerFrameHeaderSchema.safeParse(parseJson<unknown>(headerBytes));
  if (!parsed.success) return asFailure("RENDER_FAILED", "Worker protocol header failed validation");
  const header: TemplateWorkerFrameHeader = parsed.data;
  if (header.status === "ok" && ended.code !== 0) return asFailure("RENDER_FAILED", "Worker exited unexpectedly after an ostensibly successful frame");
  if (header.jobId !== expectedJobId) return asFailure("RENDER_FAILED", "Worker protocol job identity does not match");
  const pdf = stdout.subarray(4 + headerLength);
  if (pdf.byteLength !== header.pdfByteLength) return asFailure("RENDER_FAILED", "Worker protocol PDF length is inconsistent");
  if (header.status === "failure" && (header.failure === null || header.pdfByteLength !== 0)) return asFailure("RENDER_FAILED", "Worker failure frame contained output");
  if (header.status === "ok" && header.failure !== null) return asFailure("RENDER_FAILED", "Worker success frame contained a failure");
  const runtime = { ...header.runtime, imageId: expectedImageId };
  const capture = TemplateWorkerCaptureSchema.safeParse({
    jobId: header.jobId,
    engineVersion: header.engineVersion,
    renderInputSha256: header.renderInputSha256,
    observations: header.observations,
    runtime,
    failure: header.failure,
    pdfBytes: pdf.byteLength > 0 ? new Uint8Array(pdf) : null,
  });
  if (!capture.success) return asFailure("RENDER_FAILED", "Worker capture failed API validation");
  return ok(capture.data);
};

const parseProbe = (bytes: Uint8Array): Result<TemplateRuntimeProof, TemplateArtifactError> => {
  const value = parseSingleJson<unknown>(bytes);
  const parsed = TemplateRuntimeProofSchema.safeParse(value);
  if (!parsed.success) return adapterUnavailable("Trusted worker probe returned an invalid proof receipt");
  if (parsed.data.checks.some((check) => !check.passed)) return adapterUnavailable("Trusted worker probe did not prove the runtime profile");
  return ok(parsed.data);
};

const proofArgs = (imageId: string, staging: string, daemonId: string, daemonVersion: string, architecture: string, containerName: string): string[] => [
  "run", "--pull=never", "--name", containerName, "--user", "65532:65532", "--security-opt", "no-new-privileges:true", "--cap-drop", "ALL",
  // Docker's default seccomp profile is selected by omission; unconfined is never requested.
  "--read-only", "--network", "none",
  "--pids-limit", "64", "--memory", "536870912", "--memory-swap", "536870912", "--cpu-period", "100000", "--cpu-quota", "100000",
  "--log-driver", "none", "--env", "PATH=/usr/local/bin:/usr/bin:/bin", "--env", "LANG=C.UTF-8", "--env", "TZ=UTC", "--env", "HOME=/tmp",
  "--mount", `type=bind,src=${staging},dst=/input,readonly,bind-propagation=rprivate`,
  "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=67108864,uid=65532,gid=65532,mode=700",
  "--tmpfs", "/output:rw,noexec,nosuid,nodev,size=20971520,uid=65532,gid=65532,mode=700",
  "--entrypoint", PYTHON_PATH, imageId, PROBE_PATH, "--operation", "proof", "--image-id", imageId, "--daemon-id", daemonId, "--daemon-version", daemonVersion, "--architecture", architecture,
];

const makeProbeStaging = async (jobRoot: string): Promise<{ root: string; input: string }> => {
  await ensurePrivateDirectory(jobRoot);
  const root = await mkdtemp(join(jobRoot, "proof-"));
  await chmod(root, 0o700);
  const input = join(root, "input");
  await ensurePrivateDirectory(input);
  await writeFile(join(input, "sentinel.txt"), "trusted probe input\n", { mode: 0o400 });
  await chmod(input, 0o555);
  await chmod(join(input, "sentinel.txt"), 0o444);
  return { root, input };
};

export const proveTemplateRuntime = async (
  config: TemplateRuntimeConfig,
): Promise<Result<TemplateRuntimeProof, TemplateArtifactError>> => {
  const validConfig = TemplateRuntimeConfigSchema.safeParse(config);
  if (!validConfig.success) return adapterUnavailable("Template runtime configuration is invalid");
  const reference = imageReference(validConfig.data.imageRef);
  if (!reference) return adapterUnavailable("Template runtime image reference is not immutable");
  const image = await inspectImage(reference);
  if (!image.ok) return image;
  const daemon = await inspectDaemon();
  if (!daemon.ok) return daemon;
  let staging: { root: string; input: string } | undefined;
  const probeContainer = `snc-template-probe-${token().slice(0, 20)}`;
  try {
    staging = await makeProbeStaging(resolve(validConfig.data.jobRoot));
    const probe = await runCommand(proofArgs(image.value.imageId, staging.input, String(daemon.value.ID), String(daemon.value.ServerVersion), String(daemon.value.Architecture ?? ARCHITECTURES[process.arch] ?? process.arch), probeContainer), COMMAND_TIMEOUT_MS);
    const copied = await runCommand(["cp", `${probeContainer}:/output/proof.json`, join(staging.root, "proof.json")], COMMAND_TIMEOUT_MS);
    const receiptBytes = copied.code === 0 ? await readFile(join(staging.root, "proof.json")) : probe.stdout;
    if (probe.timedOut || (probe.code !== 0 && receiptBytes.byteLength === 0)) return adapterUnavailable(`Trusted containment probe failed: ${boundedMessage(probe.stderr)}`);
    const receipt = parseProbe(receiptBytes);
    if (!receipt.ok) return receipt;
    if (receipt.value.imageId !== image.value.imageId) return adapterUnavailable("Trusted probe image identity does not match Docker inspection");
    if (receipt.value.daemonId !== daemon.value.ID || receipt.value.daemonVersion !== daemon.value.ServerVersion || receipt.value.architecture !== (daemon.value.Architecture ?? ARCHITECTURES[process.arch] ?? process.arch)) return adapterUnavailable("Trusted probe daemon identity does not match the inspected daemon");
    return receipt;
  } catch {
    return adapterUnavailable("Containment preflight staging could not be created");
  } finally {
    await runCommand(["container", "rm", "--force", probeContainer], CLEANUP_TIMEOUT_MS).catch(() => undefined);
    if (staging) {
      await chmod(join(staging.root, "input"), 0o700).catch(() => undefined);
      await chmod(join(staging.root, "input", "sentinel.txt"), 0o600).catch(() => undefined);
      await rm(staging.root, { recursive: true, force: true }).catch(() => undefined);
    }
  }
};

const activeSlots = new Map<string, { readonly token: string; readonly close: () => Promise<void> }>();

class TemplateRuntimeHandle implements TemplateRuntime {
  readonly profile = PROFILE;
  private closed = false;
  private activeContainer: { name: string; imageId: string; staging: string; journal: string; token: string } | null = null;
  private readonly slot: string;

  constructor(private readonly config: TemplateRuntimeConfig, private readonly imageId: string, slot: string, private readonly journal: string) {
    this.slot = slot;
  }

  async execute(
    input: TemplateWorkerInput,
    admitted: AdmittedTemplatePackage,
    signal?: AbortSignal,
  ): Promise<Result<TemplateWorkerCapture, TemplateRuntimeFailure>> {
    const fail = (error: TemplateArtifactError, capture: TemplateWorkerCapture | null = null): Result<TemplateWorkerCapture, TemplateRuntimeFailure> => err({ error, capture });
    if (this.closed) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Template runtime is closed"));
    const currentImage = await inspectImage(this.config.imageRef);
    if (!currentImage.ok) return fail(currentImage.error);
    if (currentImage.value.imageId !== this.imageId) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Selected immutable worker image changed after proof"));
    const parsedInput = TemplateWorkerInputSchema.safeParse(input);
    if (!parsedInput.success) return fail(new TemplateArtifactError("INPUT_INVALID", "Template worker input is invalid"));
    if (!admitted || typeof admitted.readAsset !== "function") return fail(new TemplateArtifactError("INVALID_PACKAGE", "Admitted template package is invalid"));
    const source = admitted.descriptor?.source;
    if (source && (source.kind !== "typst" || source.engineVersion !== ENGINE_VERSION)) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Template source engine version is unsupported"));
    if (this.activeContainer) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Template runtime slot is busy"));
    const attempt = token();
    const containerName = safeSlot(this.config.deploymentId);
    let staging: string | undefined;
    let journalWritten = false;
    let createAmbiguous = false;
    let quarantine = false;
    let result: Result<TemplateWorkerCapture, TemplateRuntimeFailure> = fail(new TemplateArtifactError("RENDER_FAILED", "Worker execution did not produce a result"));
    try {
      staging = await stageSnapshot(resolve(this.config.jobRoot), parsedInput.data, admitted, attempt);
      const journalValue: Journal = { token: attempt, containerName, staging, createdAt: new Date().toISOString(), status: "creating" };
      await writeJournal(this.journal, journalValue);
      journalWritten = true;
      this.activeContainer = { name: containerName, imageId: this.imageId, staging, journal: this.journal, token: attempt };
      const create = await runCommand(dockerCreateArgs(this.imageId, containerName, staging, attempt), COMMAND_TIMEOUT_MS);
      if (create.code !== 0 || create.timedOut) {
        createAmbiguous = create.timedOut;
        quarantine = true;
        result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", `Worker container could not be created: ${boundedMessage(create.stderr)}`));
      } else {
        const createdId = boundedMessage(create.stdout).trim();
        if (!/^[a-f0-9]{12,128}$/.test(createdId)) {
          result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Docker returned an invalid worker container identity"));
        } else {
          const inspected = await inspectContainer(containerName);
          if (!inspected.ok) { quarantine = true; result = fail(inspected.error); }
          else if (inspected.value.Image !== this.imageId) result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Worker container image identity does not match the inspected image"));
          else {
            const labels = inspected.value.Config?.Labels;
            if (typeof labels !== "object" || labels === null || (labels as Record<string, unknown>)["snc.template-token"] !== attempt) {
              quarantine = true;
              result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Worker container token does not match the owned attempt"));
            } else {
            await writeJournal(this.journal, { ...journalValue, status: "running" });
            // `docker start --attach` owns the start/attach handshake. Spawning
            // `attach` before `start` races stopped-container rejection and can
            // lose the first protocol frame.
            const attached = spawn(DOCKER, ["start", "--attach", "--detach-keys", "", containerName], { env: controlledEnv(), stdio: ["pipe", "pipe", "pipe"] });
            {
              const abort = (): void => { attached.kill("SIGTERM"); };
              if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
              const framePromise = readFrame(attached, parsedInput.data.jobId, this.imageId);
              const deadline = new Promise<never>((_, reject) => {
                const timer = setTimeout(() => { attached.kill("SIGTERM"); reject(new Error("wall deadline exceeded")); }, PROFILE.limits.wallMs + 2_000);
                timer.unref();
                framePromise.finally(() => clearTimeout(timer)).catch(() => undefined);
              });
              try {
                const capture = await Promise.race([framePromise, deadline]);
                if (!capture.ok) result = fail(capture.error);
                else if (capture.value.renderInputSha256 !== digestBytes(new TextEncoder().encode(parsedInput.data.dataJson))) result = fail(new TemplateArtifactError("RENDER_FAILED", "Worker input hash does not match the caller input"), capture.value);
                else if (capture.value.failure) result = fail(new TemplateArtifactError(capture.value.failure.reason, capture.value.failure.message), capture.value);
                else result = ok(capture.value);
              } catch (cause) {
                result = fail(new TemplateArtifactError(cause instanceof Error && cause.message.includes("wall") ? "RENDER_TIMEOUT" : "RENDER_FAILED", cause instanceof Error ? cause.message : "Worker execution failed"));
              } finally {
                if (signal) signal.removeEventListener("abort", abort);
              }
            }
            }
          }
        }
      }
    } catch (cause) {
      result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", cause instanceof Error ? cause.message : "Worker execution could not start"));
    } finally {
      const cleanup = this.activeContainer ? await cleanupContainer(this.activeContainer.name, this.activeContainer.imageId, this.activeContainer.token) : ok(undefined);
      this.activeContainer = null;
      if (staging) {
        await relaxTree(dirname(staging)).catch(() => undefined);
        await rm(dirname(staging), { recursive: true, force: true }).catch(() => undefined);
      }
      if (cleanup.ok && journalWritten && !createAmbiguous && !quarantine) await removeJournal(this.journal).catch(() => undefined);
      if (!cleanup.ok || createAmbiguous || quarantine) {
        await writeJournal(this.journal, { token: attempt, containerName, staging: staging ?? "", createdAt: new Date().toISOString(), status: "cleanup-pending" }).catch(() => undefined);
        result = fail(cleanup.ok ? new TemplateArtifactError("ADAPTER_UNAVAILABLE", createAmbiguous ? "Worker create acknowledgement was lost; cleanup is pending" : "Worker runtime is quarantined; reconciliation is pending") : cleanup.error);
      }
    }
    return result;
  }

  async close(): Promise<Result<void, TemplateArtifactError>> {
    if (this.closed) return ok(undefined);
    this.closed = true;
    if (this.activeContainer) {
      const cleanup = await cleanupContainer(this.activeContainer.name, this.activeContainer.imageId, this.activeContainer.token);
      if (!cleanup.ok) return cleanup;
      await relaxTree(dirname(this.activeContainer.staging)).catch(() => undefined);
      await rm(dirname(this.activeContainer.staging), { recursive: true, force: true }).catch(() => undefined);
      await removeJournal(this.journal).catch(() => undefined);
      this.activeContainer = null;
    }
    activeSlots.delete(this.slot);
    return ok(undefined);
  }
}

const verifyProfile = (): Result<TemplateExecutionProfile, TemplateArtifactError> => {
  const parsed = TemplateExecutionProfileSchema.safeParse(PROFILE);
  return parsed.success ? ok(parsed.data) : asFailure("ADAPTER_UNAVAILABLE", "Contained runtime profile is invalid");
};

export interface TemplateRuntime {
  readonly profile: TemplateExecutionProfile;
  execute(input: TemplateWorkerInput, snapshot: AdmittedTemplatePackage, signal?: AbortSignal): Promise<Result<TemplateWorkerCapture, TemplateRuntimeFailure>>;
  close(): Promise<Result<void, TemplateArtifactError>>;
}

export const createTemplateRuntime = async (
  config: TemplateRuntimeConfig,
): Promise<Result<TemplateRuntime, TemplateArtifactError>> => {
  const validConfig = TemplateRuntimeConfigSchema.safeParse(config);
  if (!validConfig.success) return adapterUnavailable("Template runtime configuration is invalid");
  const reference = imageReference(validConfig.data.imageRef);
  if (!reference) return adapterUnavailable("Template runtime image reference is not immutable");
  const slot = `${resolve(validConfig.data.jobRoot)}:${safeSlot(validConfig.data.deploymentId)}`;
  if (activeSlots.has(slot)) return adapterUnavailable("Template runtime deployment slot is busy");
  const reservation = token();
  let acquired = false;
  activeSlots.set(slot, { token: reservation, close: async () => undefined });
  try {
    const image = await inspectImage(reference);
    if (!image.ok) return image;
    const journal = journalPath(resolve(validConfig.data.jobRoot), validConfig.data.deploymentId);
    const reconciled = await reconcileJournal(journal, image.value.imageId, validConfig.data.jobRoot, safeSlot(validConfig.data.deploymentId));
    if (!reconciled.ok) return reconciled;
    const profile = verifyProfile();
    if (!profile.ok) return profile;
    const proof = await proveTemplateRuntime(validConfig.data);
    if (!proof.ok) return proof;
    if (proof.value.imageId !== image.value.imageId) return adapterUnavailable("Runtime proof image identity is stale");
    const handle = new TemplateRuntimeHandle(validConfig.data, image.value.imageId, slot, journal);
    activeSlots.set(slot, { token: reservation, close: async () => { await handle.close(); } });
    acquired = true;
    return ok(handle);
  } finally {
    if (!acquired) activeSlots.delete(slot);
  }
};

export const templateRuntimeProfile = (): TemplateExecutionProfile => PROFILE;
export type { TemplateRuntimeConfig, TemplateRuntimeImageReference, TemplateRuntimeProof, TemplatePageRequest, TemplateWorkerInput, TemplateRuntimeFailure } from "./template-worker-protocol.js";
export type { TemplateRenderRequirements };