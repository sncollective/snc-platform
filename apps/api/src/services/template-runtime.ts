import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:net";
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
const RUNNER_PATH = "/opt/template-render/src/supervisor.py";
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
  readonly Config?: { readonly Labels?: unknown; readonly User?: unknown };
  readonly HostConfig?: {
    readonly NetworkMode?: unknown;
    readonly IpcMode?: unknown;
    readonly PidMode?: unknown;
    readonly ReadonlyRootfs?: unknown;
    readonly SecurityOpt?: unknown;
    readonly CapDrop?: unknown;
    readonly Memory?: unknown;
    readonly MemorySwap?: unknown;
    readonly PidsLimit?: unknown;
    readonly CpuQuota?: unknown;
    readonly CpuPeriod?: unknown;
    readonly RestartPolicy?: { readonly Name?: unknown };
    readonly LogConfig?: { readonly Type?: unknown };
    readonly Tmpfs?: unknown;
  };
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

const effectiveSettingsError = (inspection: DockerContainerInspect): string | null => {
  const config = inspection.Config;
  const host = inspection.HostConfig;
  if (!config || !host) return "Docker did not expose effective worker security settings";
  const security = Array.isArray(host.SecurityOpt) ? host.SecurityOpt : [];
  const caps = Array.isArray(host.CapDrop) ? host.CapDrop : [];
  const tmpfs = host.Tmpfs && typeof host.Tmpfs === "object" ? host.Tmpfs as Record<string, unknown> : {};
  const options = (path: string): string => {
    const value = tmpfs[path];
    return Array.isArray(value) ? value.join(",") : typeof value === "string" ? value : "";
  };
  const requiredTmpfs = (path: string, size: string): boolean => {
    const value = options(path);
    return value.includes("rw") && value.includes("noexec") && value.includes("nosuid") && value.includes("nodev") && value.includes(`size=${size}`);
  };
  if (config.User !== "65532:65532" || host.NetworkMode !== "none" || (host.IpcMode && host.IpcMode !== "private") || (host.PidMode && host.PidMode !== "private") || host.ReadonlyRootfs !== true) return "Effective worker identity, namespace, network or rootfs settings are unsafe";
  if (!security.includes("no-new-privileges:true") || !caps.some((value) => value === "ALL")) return "Effective worker privilege settings are unsafe";
  if (host.Memory !== PROFILE.limits.memoryBytes || host.MemorySwap !== PROFILE.limits.memoryBytes || host.PidsLimit !== 64 || host.CpuQuota !== PROFILE.limits.cpuQuota?.quotaMicros || host.CpuPeriod !== PROFILE.limits.cpuQuota?.periodMicros) return "Effective worker cgroup settings do not match the proven profile";
  if (host.RestartPolicy?.Name !== "no" || host.LogConfig?.Type !== "none" || !requiredTmpfs("/tmp", "67108864") || !requiredTmpfs("/output", "20971520")) return "Effective worker lifecycle, logging or tmpfs settings are unsafe";
  return null;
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
  let stderrBytes = 0;
  let prefix = Buffer.alloc(4);
  let prefixOffset = 0;
  let headerLength: number | null = null;
  let headerBytes = Buffer.alloc(0);
  let headerOffset = 0;
  let pdfBytes = Buffer.alloc(0);
  let pdfOffset = 0;
  let rejected = false;
  let rejection = "Worker protocol frame is invalid";
  let header: TemplateWorkerFrameHeader | null = null;
  const rejectFrame = (message: string): void => { if (!rejected) { rejected = true; rejection = message; child.kill("SIGTERM"); } };
  child.stderr.on("data", (chunk: Buffer | string) => { stderrBytes += Buffer.byteLength(chunk); if (stderrBytes > STDERR_LIMIT) rejectFrame("Worker diagnostics exceeded the protocol bound"); });
  const ended = await new Promise<{ readonly code: number | null }>((resolveResult) => {
    child.stdout.on("data", (chunk: Buffer | string) => {
      if (rejected) return;
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      let offset = 0;
      while (offset < bytes.byteLength && !rejected) {
        if (prefixOffset < 4) {
          const copied = Math.min(4 - prefixOffset, bytes.byteLength - offset);
          bytes.copy(prefix, prefixOffset, offset, offset + copied);
          prefixOffset += copied;
          offset += copied;
          if (prefixOffset === 4) {
            headerLength = prefix.readUInt32BE(0);
            if (headerLength < 2 || headerLength > FRAME_HEADER_LIMIT) { rejectFrame("Worker protocol header length exceeded its bound"); continue; }
            headerBytes = Buffer.alloc(headerLength);
          }
          continue;
        }
        if (headerOffset < (headerLength ?? 0)) {
          const copied = Math.min((headerLength ?? 0) - headerOffset, bytes.byteLength - offset);
          bytes.copy(headerBytes, headerOffset, offset, offset + copied);
          headerOffset += copied;
          offset += copied;
          if (headerOffset === headerLength) {
            const parsed = TemplateWorkerFrameHeaderSchema.safeParse(parseJson<unknown>(headerBytes));
            if (!parsed.success) { rejectFrame("Worker protocol header failed validation"); continue; }
            header = parsed.data;
            if (header.jobId !== expectedJobId) { rejectFrame("Worker protocol job identity does not match"); continue; }
            if (header.pdfByteLength > PDF_LIMIT) { rejectFrame("Worker protocol PDF length exceeded its bound"); continue; }
            if (header.status === "failure" && (header.failure === null || header.pdfByteLength !== 0)) { rejectFrame("Worker failure frame contained output"); continue; }
            if (header.status === "ok" && header.failure !== null) { rejectFrame("Worker success frame contained a failure"); continue; }
            pdfBytes = Buffer.alloc(header.pdfByteLength);
            pdfOffset = 0;
          }
          continue;
        }
        const expectedPdf = header?.pdfByteLength ?? 0;
        if (pdfOffset < expectedPdf) {
          const copied = Math.min(expectedPdf - pdfOffset, bytes.byteLength - offset);
          bytes.copy(pdfBytes, pdfOffset, offset, offset + copied);
          pdfOffset += copied;
          offset += copied;
          continue;
        }
        // Once the declared PDF is complete, every further byte is trailing
        // protocol data and is rejected without accumulating it.
        rejectFrame("Worker protocol frame contained trailing bytes");
      }
    });
    child.once("error", () => resolveResult({ code: null }));
    child.once("close", (code) => resolveResult({ code }));
  });
  if (rejected || stderrBytes > STDERR_LIMIT) return asFailure("RENDER_FAILED", rejection);
  const completedHeader = header as TemplateWorkerFrameHeader | null;
  if (!completedHeader || prefixOffset !== 4 || headerOffset !== headerLength || pdfOffset !== completedHeader.pdfByteLength) return asFailure("RENDER_FAILED", "Worker protocol frame is truncated");
  if (completedHeader.status === "ok" && ended.code !== 0) return asFailure("RENDER_FAILED", "Worker exited unexpectedly after an ostensibly successful frame");
  const runtime = { ...completedHeader.runtime, imageId: expectedImageId };
  const capture = TemplateWorkerCaptureSchema.safeParse({
    jobId: completedHeader.jobId,
    engineVersion: completedHeader.engineVersion,
    renderInputSha256: completedHeader.renderInputSha256,
    observations: completedHeader.observations,
    runtime,
    failure: completedHeader.failure,
    pdfBytes: pdfBytes.byteLength > 0 ? new Uint8Array(pdfBytes) : null,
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

const proofArgs = (imageId: string, staging: string, daemonId: string, daemonVersion: string, architecture: string, containerName: string, networkTestPort: number): string[] => [
  "run", "--pull=never", "--name", containerName, "--user", "65532:65532", "--security-opt", "no-new-privileges:true", "--cap-drop", "ALL",
  // The production image entrypoint is intentionally retained. supervisor.py
  // recognizes controller-owned probe.json and invokes the trusted probe child.
  "--read-only", "--network", "none",
  "--pids-limit", "64", "--memory", "536870912", "--memory-swap", "536870912", "--cpu-period", "100000", "--cpu-quota", "100000",
  "--restart", "no", "--log-driver", "none", "--env", "PATH=/usr/local/bin:/usr/bin:/bin", "--env", "LANG=C.UTF-8", "--env", "TZ=UTC", "--env", "HOME=/tmp", "--env", "SNC_TRUSTED_PROBE=1",
  "--mount", `type=bind,src=${staging},dst=/input,readonly,bind-propagation=rprivate`,
  "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=67108864,uid=65532,gid=65532,mode=700",
  "--tmpfs", "/output:rw,noexec,nosuid,nodev,size=20971520,uid=65532,gid=65532,mode=700",
  imageId,
];

const makeProbeStaging = async (jobRoot: string, probe: { readonly daemonId: string; readonly daemonVersion: string; readonly imageId: string; readonly architecture: string; readonly networkTestPort: number }): Promise<{ root: string; input: string }> => {
  await ensurePrivateDirectory(jobRoot);
  const root = await mkdtemp(join(jobRoot, "proof-"));
  await chmod(root, 0o700);
  const input = join(root, "input");
  await ensurePrivateDirectory(input);
  await writeFile(join(input, "sentinel.txt"), "trusted probe input\n", { mode: 0o400 });
  await writeFile(join(input, "probe.json"), JSON.stringify(probe), { mode: 0o400 });
  await chmod(input, 0o555);
  await chmod(join(input, "sentinel.txt"), 0o444);
  await chmod(join(input, "probe.json"), 0o444);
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
  const testListener = createServer();
  try {
    const networkTestPort = await new Promise<number>((resolvePort, reject) => {
      testListener.once("error", reject);
      testListener.listen(0, "127.0.0.1", () => {
        const address = testListener.address();
        if (address && typeof address === "object") resolvePort(address.port);
        else reject(new Error("network proof listener did not bind"));
      });
    });
    staging = await makeProbeStaging(resolve(validConfig.data.jobRoot), {
      daemonId: String(daemon.value.ID),
      daemonVersion: String(daemon.value.ServerVersion),
      imageId: image.value.imageId,
      architecture: String(daemon.value.Architecture ?? ARCHITECTURES[process.arch] ?? process.arch),
      networkTestPort,
    });
    const probe = await runCommand(proofArgs(image.value.imageId, staging.input, String(daemon.value.ID), String(daemon.value.ServerVersion), String(daemon.value.Architecture ?? ARCHITECTURES[process.arch] ?? process.arch), probeContainer, networkTestPort), COMMAND_TIMEOUT_MS);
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
    testListener.close();
    await runCommand(["container", "rm", "--force", probeContainer], CLEANUP_TIMEOUT_MS).catch(() => undefined);
    if (staging) {
      await chmod(join(staging.root, "input"), 0o700).catch(() => undefined);
      await chmod(join(staging.root, "input", "sentinel.txt"), 0o600).catch(() => undefined);
      await rm(staging.root, { recursive: true, force: true }).catch(() => undefined);
    }
  }
};

const activeSlots = new Map<string, { readonly token: string; readonly close: () => Promise<void> }>();

type RuntimeAttempt = {
  readonly token: string;
  readonly containerName: string;
  readonly done: Promise<void>;
  staging?: string;
  journalWritten: boolean;
  containerCreated: boolean;
  uncertain: boolean;
};

type RuntimeQuarantine = Readonly<{ token: string; containerName: string; staging: string; reason: string }>;

class TemplateRuntimeHandle implements TemplateRuntime {
  readonly profile = PROFILE;
  private closed = false;
  private closing = false;
  private inFlight: RuntimeAttempt | null = null;
  private quarantine: RuntimeQuarantine | null = null;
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
    // Reservation is synchronous and occurs before the first await. Every
    // subsequent ownership decision is attempt-local, never a mutable shared
    // container field.
    if (this.closed || this.closing) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Template runtime is closed or closing"));
    if (this.inFlight) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Template runtime slot is busy"));
    let resolveDone!: () => void;
    const attempt: RuntimeAttempt = {
      token: token(),
      containerName: safeSlot(this.config.deploymentId),
      done: new Promise<void>((resolve) => { resolveDone = resolve; }),
      journalWritten: false,
      containerCreated: false,
      uncertain: false,
    };
    this.inFlight = attempt;
    let result: Result<TemplateWorkerCapture, TemplateRuntimeFailure> = fail(new TemplateArtifactError("RENDER_FAILED", "Worker execution did not produce a result"));
    try {
      if (this.quarantine) {
        const reconciled = await reconcileJournal(this.journal, this.imageId, this.config.jobRoot, attempt.containerName);
        if (!reconciled.ok) return fail(reconciled.error);
        this.quarantine = null;
      }
      const currentImage = await inspectImage(this.config.imageRef);
      if (!currentImage.ok) return fail(currentImage.error);
      if (currentImage.value.imageId !== this.imageId) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Selected immutable worker image changed after proof"));
      const parsedInput = TemplateWorkerInputSchema.safeParse(input);
      if (!parsedInput.success) return fail(new TemplateArtifactError("INPUT_INVALID", "Template worker input is invalid"));
      if (!admitted || typeof admitted.readAsset !== "function") return fail(new TemplateArtifactError("INVALID_PACKAGE", "Template worker package is invalid"));
      const source = admitted.descriptor?.source;
      if (source && (source.kind !== "typst" || source.engineVersion !== ENGINE_VERSION)) return fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Template source engine version is unsupported"));
      const staging = await stageSnapshot(resolve(this.config.jobRoot), parsedInput.data, admitted, attempt.token);
      attempt.staging = staging;
      const journalValue: Journal = { token: attempt.token, containerName: attempt.containerName, staging, createdAt: new Date().toISOString(), status: "creating" };
      try {
        await writeJournal(this.journal, journalValue);
        attempt.journalWritten = true;
      } catch (error) {
        attempt.uncertain = true;
        throw error;
      }
      const create = await runCommand(dockerCreateArgs(this.imageId, attempt.containerName, staging, attempt.token), COMMAND_TIMEOUT_MS);
      if (create.code !== 0 || create.timedOut) {
        attempt.uncertain = true;
        result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", `Worker container could not be created: ${boundedMessage(create.stderr)}`));
      } else {
        attempt.containerCreated = true;
        const createdId = boundedMessage(create.stdout).trim();
        if (!/^[a-f0-9]{12,128}$/.test(createdId)) {
          attempt.uncertain = true;
          result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Docker returned an invalid worker container identity"));
        } else {
          const inspected = await inspectContainer(attempt.containerName);
          if (!inspected.ok) {
            attempt.uncertain = true;
            result = fail(inspected.error);
          } else if (inspected.value.Image !== this.imageId) {
            attempt.uncertain = true;
            result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Worker container image identity does not match the inspected image"));
          } else {
            const settingsError = effectiveSettingsError(inspected.value);
            const labels = inspected.value.Config?.Labels;
            if (settingsError !== null) {
              result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", settingsError));
            } else if (typeof labels !== "object" || labels === null || (labels as Record<string, unknown>)["snc.template-token"] !== attempt.token) {
              attempt.uncertain = true;
              result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Worker container token does not match the owned attempt"));
            } else {
              await writeJournal(this.journal, { ...journalValue, status: "running" });
              const attached = spawn(DOCKER, ["start", "--attach", "--detach-keys", "", attempt.containerName], { env: controlledEnv(), stdio: ["pipe", "pipe", "pipe"] });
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
    } catch (cause) {
      result = fail(new TemplateArtifactError("ADAPTER_UNAVAILABLE", cause instanceof Error ? cause.message : "Worker execution could not start"));
    } finally {
      const cleanup = attempt.containerCreated ? await cleanupContainer(attempt.containerName, this.imageId, attempt.token) : ok(undefined);
      if (attempt.staging && cleanup.ok && !attempt.uncertain) {
        await relaxTree(dirname(attempt.staging)).catch(() => undefined);
        await rm(dirname(attempt.staging), { recursive: true, force: true }).catch(() => undefined);
      }
      if (cleanup.ok && attempt.journalWritten && !attempt.uncertain) {
        await removeJournal(this.journal).catch(() => undefined);
      }
      if (!cleanup.ok || attempt.uncertain) {
        const staging = attempt.staging ?? "";
        this.quarantine = { token: attempt.token, containerName: attempt.containerName, staging, reason: cleanup.ok ? "cleanup acknowledgement was uncertain" : cleanup.error.message };
        await writeJournal(this.journal, { token: attempt.token, containerName: attempt.containerName, staging, createdAt: new Date().toISOString(), status: "cleanup-pending" }).catch(() => undefined);
        result = fail(cleanup.ok ? new TemplateArtifactError("ADAPTER_UNAVAILABLE", "Worker runtime is quarantined; durable cleanup reconciliation is pending") : cleanup.error);
      }
      this.inFlight = null;
      resolveDone();
    }
    return result;
  }

  async close(): Promise<Result<void, TemplateArtifactError>> {
    if (this.closed) return ok(undefined);
    this.closing = true;
    const attempt = this.inFlight;
    if (attempt) {
      const completed = await Promise.race([attempt.done.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), CLEANUP_TIMEOUT_MS + COMMAND_TIMEOUT_MS))]);
      if (!completed) {
        this.closing = false;
        return adapterUnavailable("Template runtime close timed out while an execution was still staging or cleaning up");
      }
    }
    if (this.quarantine) {
      const reconciled = await reconcileJournal(this.journal, this.imageId, this.config.jobRoot, this.quarantine.containerName);
      if (!reconciled.ok) {
        this.closing = false;
        return reconciled;
      }
      this.quarantine = null;
    }
    this.closed = true;
    this.closing = false;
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
