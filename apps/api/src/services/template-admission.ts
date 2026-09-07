import { createHash } from "node:crypto";
import { O_NOFOLLOW } from "node:constants";
import { lstat, open, readdir } from "node:fs/promises";
import type { BigIntStats, Dirent } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import { isAbsolute, join, normalize, relative, sep } from "node:path";

import {
  HashSchema,
  TemplatePackageDescriptorSchema,
  TemplateRenderRequirementsSchema,
  TemplateExecutionProfileSchema,
  TemplateObservationKeySchema,
  TemplateGuaranteeSchema,
} from "@snc/shared";
import type {
  TemplateExecutionProfile,
  TemplateObservationKey,
  TemplatePackageDescriptor,
  TemplateRenderRequirements,
} from "@snc/shared";
import { err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import {
  createTemplateAssetSnapshot,
} from "./template-asset-snapshot.js";
import type { TemplateAssetSnapshot } from "./template-asset-snapshot.js";
import { TemplateArtifactError } from "./template-artifact-error.js";

const MAX_MANIFEST_BYTES = 128 * 1024;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_ENTRIES = 256;
const MAX_PAYLOAD_FILES = 128;
const MAX_DEPTH = 8;
const textDecoder = new TextDecoder("utf-8", { fatal: true });
const textEncoder = new TextEncoder();

const rejected = (
  reason: ConstructorParameters<typeof TemplateArtifactError>[0],
  message: string,
): Result<never, TemplateArtifactError> => err(new TemplateArtifactError(reason, message));

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

const deepFreeze = <T>(value: T): T => {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  Object.freeze(value);
  return value;
};

const ownerUid = (): number => (typeof process.getuid === "function" ? process.getuid() : 0);
const acceptedOwner = (uid: number): boolean => uid === 0 || uid === ownerUid();
const isDirectory = (mode: number): boolean => (mode & 0o170000) === 0o040000;
const isRegularFile = (mode: number): boolean => (mode & 0o170000) === 0o100000;
const isSymlink = (mode: number): boolean => (mode & 0o170000) === 0o120000;
const isSticky = (mode: number): boolean => (mode & 0o1000) !== 0;
const isGroupOrWorldWritable = (mode: number): boolean => (mode & 0o022) !== 0;
const isPrivate0700 = (mode: number): boolean => (mode & 0o7777) === 0o700;

const statIdentity = (value: BigIntStats): readonly bigint[] => [
  value.dev,
  value.ino,
  value.size,
  value.mtimeNs,
  value.ctimeNs,
];

const sameStat = (left: BigIntStats, right: BigIntStats): boolean =>
  statIdentity(left).every((value, index) => value === statIdentity(right)[index]);

const ensureDirectoryPath = async (directory: string): Promise<Result<string, TemplateArtifactError>> => {
  if (typeof directory !== "string" || !isAbsolute(directory) || directory.includes("\0")) {
    return rejected("PATH_INVALID", "Template package path is invalid");
  }
  const normalized = normalize(directory);
  const components = normalized.split(sep).filter(Boolean);
  let current = normalized.startsWith(sep) ? sep : "";
  let stickyAncestor = false;
  try {
    for (let index = 0; index < components.length; index += 1) {
      current = current === sep ? join(current, components[index] as string) : join(current, components[index] as string);
      const stat = await lstat(current, { bigint: true });
      const mode = Number(stat.mode);
      if (isSymlink(mode) || !isDirectory(mode) || !acceptedOwner(Number(stat.uid))) {
        return rejected("PATH_INVALID", "Template package path is not a private directory");
      }
      const stickyTemp = Number(stat.uid) === 0 && isSticky(mode);
      const childOfStickyTemp = stickyAncestor && isPrivate0700(mode) && acceptedOwner(Number(stat.uid));
      if (stickyAncestor && !isPrivate0700(mode)) {
        return rejected("PATH_INVALID", "Temporary package child must be a private directory");
      }
      if (isGroupOrWorldWritable(mode) && !stickyTemp && !childOfStickyTemp) {
        return rejected("PATH_INVALID", "Template package path is writable by another user");
      }
      stickyAncestor = stickyTemp;
    }
    const finalStat = await lstat(normalized, { bigint: true });
    if (!isDirectory(Number(finalStat.mode)) || isGroupOrWorldWritable(Number(finalStat.mode)) || isSticky(Number(finalStat.mode))) {
      return rejected("PATH_INVALID", "Template package root is not a private directory");
    }
    return ok(normalized);
  } catch {
    return rejected("PATH_INVALID", "Template package path cannot be inspected");
  }
};

const pathExtension = (path: string): string => {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot).toLowerCase();
};

const REJECTED_CARRIERS = new Set([".html", ".js", ".css", ".svg", ".zip", ".xml", ".idml", ".sla"]);
const ALLOWED_EXTENSIONS = new Set([".json", ".png", ".jpg", ".jpeg", ".webp", ".ttf", ".otf", ".woff", ".woff2", ".typ", ".pdf", ".txt", ".md"]);
const isRejectedCarrier = (path: string): boolean => REJECTED_CARRIERS.has(pathExtension(path));

const readLeaf = async (
  path: string,
  maxBytes: number,
): Promise<Result<Uint8Array, TemplateArtifactError>> => {
  let handle: FileHandle | undefined;
  try {
    handle = await open(path, O_NOFOLLOW | 0);
    const before = await handle.stat({ bigint: true });
    if (!isRegularFile(Number(before.mode)) || !acceptedOwner(Number(before.uid)) || before.nlink !== 1n) {
      return rejected("PATH_INVALID", "Template package contains an unsafe file");
    }
    if (isGroupOrWorldWritable(Number(before.mode))) return rejected("PATH_INVALID", "Template package contains a writable file");
    if (before.size > BigInt(maxBytes)) return rejected("LIMIT_EXCEEDED", "Template package file exceeds its byte limit");
    const chunks: Buffer[] = [];
    let size = 0;
    const chunkSize = 64 * 1024;
    while (true) {
      const chunk = Buffer.allocUnsafe(chunkSize);
      const read = await handle.read(chunk, 0, chunk.byteLength, null);
      if (read.bytesRead === 0) break;
      size += read.bytesRead;
      if (size > maxBytes) return rejected("LIMIT_EXCEEDED", "Template package file exceeds its byte limit");
      chunks.push(chunk.subarray(0, read.bytesRead));
    }
    const bytes = new Uint8Array(Buffer.concat(chunks, size));
    const after = await handle.stat({ bigint: true });
    if (!sameStat(before, after) || BigInt(bytes.byteLength) !== before.size) {
      return rejected("INTEGRITY_MISMATCH", "Template package file changed during capture");
    }
    return ok(bytes);
  } catch {
    return rejected("INVALID_PACKAGE", "Template package file cannot be read");
  } finally {
    if (handle) await handle.close().catch(() => undefined);
  }
};

type CapturedEntry = Readonly<{
  path: string;
  absolutePath: string;
  isManifest: boolean;
}>;

const collectEntries = async (root: string): Promise<Result<readonly CapturedEntry[], TemplateArtifactError>> => {
  const entries: CapturedEntry[] = [];
  const foldedPaths = new Set<string>();
  let totalEntries = 0;
  const visit = async (directory: string, depth: number): Promise<Result<void, TemplateArtifactError>> => {
    if (depth > MAX_DEPTH) return rejected("LIMIT_EXCEEDED", "Template package directory depth exceeds its limit");
    let children: readonly Dirent[];
    try {
      children = await readdir(directory, { withFileTypes: true });
    } catch {
      return rejected("INVALID_PACKAGE", "Template package directory cannot be read");
    }
    for (const child of children) {
      totalEntries += 1;
      if (totalEntries > MAX_ENTRIES) return rejected("LIMIT_EXCEEDED", "Template package has too many entries");
      const absolutePath = join(directory, child.name);
      let stat: BigIntStats;
      try {
        stat = await lstat(absolutePath, { bigint: true });
      } catch {
        return rejected("INVALID_PACKAGE", "Template package entry cannot be inspected");
      }
      const mode = Number(stat.mode);
      if (isSymlink(mode) || !acceptedOwner(Number(stat.uid))) return rejected("PATH_INVALID", "Template package contains an unsafe path");
      const path = relative(root, absolutePath).split(sep).join("/");
      if (!path || path.length > 240 || path.split("/").length > MAX_DEPTH || path.includes("\\") || path.includes("%") || path.split("/").some((part) => !/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(part))) {
        return rejected("PATH_INVALID", "Template package contains an invalid path");
      }
      const folded = path.toLowerCase();
      if (foldedPaths.has(folded)) return rejected("PATH_INVALID", "Template package contains a case-folded path collision");
      foldedPaths.add(folded);
      if (isDirectory(mode)) {
        if (isGroupOrWorldWritable(mode)) return rejected("PATH_INVALID", "Template package contains a writable directory");
        const childResult = await visit(absolutePath, depth + 1);
        if (!childResult.ok) return childResult;
        continue;
      }
      if (!isRegularFile(mode) || stat.nlink !== 1n) return rejected("PATH_INVALID", "Template package contains a special or linked file");
      if (isGroupOrWorldWritable(mode)) return rejected("PATH_INVALID", "Template package contains a writable file");
      const isManifest = path === "template.json";
      if (isRejectedCarrier(path) || !ALLOWED_EXTENSIONS.has(pathExtension(path))) return rejected("UNSUPPORTED_FORMAT", "Template package carrier is not supported");
      entries.push({ path, absolutePath, isManifest });
    }
    return ok(undefined);
  };
  const result = await visit(root, 0);
  return result.ok ? ok(entries) : result;
};

export type TemplatePackageApproval = Readonly<{
  digest: string;
  approvedBy: string;
  approvedAt: string;
}>;

export interface AdmittedTemplatePackage {
  readonly descriptor: TemplatePackageDescriptor;
  readonly digest: string;
  readonly approval: TemplatePackageApproval;
  readonly assetSnapshot: TemplateAssetSnapshot;
  readAsset(assetId: string): Result<Uint8Array, TemplateArtifactError>;
}

export const admitTemplateDirectory = async (
  directory: string,
  approval: TemplatePackageApproval,
): Promise<Result<AdmittedTemplatePackage, TemplateArtifactError>> => {
  const approvalValid = approval && typeof approval === "object" &&
    typeof approval.digest === "string" && HashSchema.safeParse(approval.digest).success &&
    typeof approval.approvedBy === "string" && approval.approvedBy.length > 0 && approval.approvedBy.length <= 2048 &&
    typeof approval.approvedAt === "string" && !Number.isNaN(Date.parse(approval.approvedAt));
  if (!approvalValid) return rejected("NOT_APPROVED", "Template package approval is invalid");

  const rootResult = await ensureDirectoryPath(directory);
  if (!rootResult.ok) return rootResult;
  const entriesResult = await collectEntries(rootResult.value);
  if (!entriesResult.ok) return entriesResult;
  const entries = entriesResult.value;
  const manifestEntry = entries.find((entry) => entry.isManifest);
  if (!manifestEntry) return rejected("INVALID_PACKAGE", "Template package manifest is missing");
  const manifestResult = await readLeaf(manifestEntry.absolutePath, MAX_MANIFEST_BYTES);
  if (!manifestResult.ok) return manifestResult;
  const manifestBytes = manifestResult.value;
  let descriptor: TemplatePackageDescriptor;
  try {
    const text = textDecoder.decode(manifestBytes);
    if (text.charCodeAt(0) === 0xfeff) throw new Error("BOM");
    const candidate = TemplatePackageDescriptorSchema.safeParse(JSON.parse(text) as unknown);
    if (!candidate.success) return rejected("INVALID_PACKAGE", "Template package manifest is invalid");
    descriptor = candidate.data;
  } catch {
    return rejected("INVALID_PACKAGE", "Template package manifest is invalid");
  }

  const payloadEntries = entries.filter((entry) => !entry.isManifest);
  if (payloadEntries.length > MAX_PAYLOAD_FILES) return rejected("LIMIT_EXCEEDED", "Template package has too many payload files");
  const descriptorPaths = new Set(descriptor.assets.map((asset) => asset.path));
  if (descriptorPaths.size !== descriptor.assets.length || payloadEntries.length !== descriptor.assets.length || payloadEntries.some((entry) => !descriptorPaths.has(entry.path))) {
    return rejected("INVALID_PACKAGE", "Template package files do not match its manifest");
  }
  const manifestDigest = sha256(manifestBytes);
  const capturedContents: Array<Readonly<{ assetId: string; bytes: Uint8Array }>> = [];
  const sortedEntries: Array<readonly [string, number, string]> = [];
  let aggregateBytes = manifestBytes.byteLength;
  for (const entry of payloadEntries) {
    const asset = descriptor.assets.find((candidate) => candidate.path === entry.path);
    if (!asset) return rejected("INVALID_PACKAGE", "Template package asset is not declared");
    const bytesResult = await readLeaf(entry.absolutePath, MAX_FILE_BYTES);
    if (!bytesResult.ok) return bytesResult;
    const bytes = bytesResult.value;
    aggregateBytes += bytes.byteLength;
    if (aggregateBytes > MAX_TOTAL_BYTES) return rejected("LIMIT_EXCEEDED", "Template package exceeds its aggregate byte limit");
    const assetDigest = sha256(bytes);
    sortedEntries.push([entry.path, bytes.byteLength, assetDigest]);
    capturedContents.push({ assetId: asset.id, bytes });
  }
  sortedEntries.sort((left, right) => left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);
  const digest = sha256(textEncoder.encode(JSON.stringify([manifestDigest, sortedEntries])));
  const snapshotResult = createTemplateAssetSnapshot(descriptor.assets, capturedContents);
  if (!snapshotResult.ok) return snapshotResult;
  if (approval.digest !== digest) return rejected("NOT_APPROVED", "Template package approval does not match the captured package");

  const frozenDescriptor = deepFreeze(descriptor);
  const frozenApproval = Object.freeze({
    digest: approval.digest,
    approvedBy: approval.approvedBy,
    approvedAt: approval.approvedAt,
  });
  const admitted: AdmittedTemplatePackage = {
    descriptor: frozenDescriptor,
    digest,
    approval: frozenApproval,
    assetSnapshot: snapshotResult.value,
    readAsset: (assetId: string) => snapshotResult.value.readAsset(assetId),
  };
  return ok(Object.freeze(admitted));
};

export const checkTemplateRequirements = (
  required: TemplateRenderRequirements,
  profile: TemplateExecutionProfile,
  supported: readonly TemplateObservationKey[],
  mode: "layout" | "pdf",
): Result<void, TemplateArtifactError> => {
  const parsedRequired = TemplateRenderRequirementsSchema.safeParse(required);
  if (!parsedRequired.success) return rejected("INPUT_INVALID", "Template render requirements are invalid");
  const parsedProfile = TemplateExecutionProfileSchema.safeParse(profile);
  if (!parsedProfile.success) return rejected("INVALID_PACKAGE", "Template execution profile is invalid");
  const knownSupported = new Set<TemplateObservationKey>();
  for (const candidate of supported) {
    const parsed = TemplateObservationKeySchema.safeParse(candidate);
    if (!parsed.success) return rejected("INPUT_INVALID", "Template observation capability is invalid");
    knownSupported.add(parsed.data);
  }
  for (const observation of parsedRequired.data.observations) {
    if (mode === "layout" && observation === "pdf") return rejected("UNSUPPORTED_REQUIREMENT", "PDF observation is unavailable in layout mode");
    if (!knownSupported.has(observation)) return rejected("UNSUPPORTED_REQUIREMENT", "Requested template observation is unavailable");
  }
  const profileGuarantees = new Set(parsedProfile.data.guarantees);
  for (const guarantee of parsedRequired.data.guarantees) {
    const parsed = TemplateGuaranteeSchema.safeParse(guarantee);
    if (!parsed.success || !profileGuarantees.has(parsed.data)) return rejected("UNSUPPORTED_REQUIREMENT", "Requested template guarantee is unavailable");
    if (parsed.data === "hard-cpu" && parsedProfile.data.limits.cpuQuota === null) {
      return rejected("UNSUPPORTED_REQUIREMENT", "Hard CPU rate is not configured");
    }
    if (parsed.data === "hard-memory" && parsedProfile.data.limits.memoryBytes === null) {
      return rejected("UNSUPPORTED_REQUIREMENT", "Hard memory is not configured");
    }
  }
  return ok(undefined);
};
