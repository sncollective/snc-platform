import { createHash } from "node:crypto";

import {
  TemplateAssetSchema,
  TemplateJsonValueSchema,
} from "@snc/shared";
import type { TemplateAsset } from "@snc/shared";
import { err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { TemplateArtifactError } from "./template-artifact-error.js";

const MAX_ASSETS = 128;
const MAX_METADATA_BYTES = 128 * 1024;
const MAX_ASSET_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const PATH_DEPTH = 8;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

const failure = (
  reason: ConstructorParameters<typeof TemplateArtifactError>[0],
  message: string,
): Result<never, TemplateArtifactError> => err(new TemplateArtifactError(reason, message));

const digestBytes = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

const deepFreeze = <T>(value: T): T => {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  Object.freeze(value);
  return value;
};

const extensionOf = (path: string): string => {
  const last = path.slice(path.lastIndexOf("/") + 1);
  const dot = last.lastIndexOf(".");
  return dot < 0 ? "" : last.slice(dot).toLowerCase();
};

const expectedExtensions: Record<TemplateAsset["kind"], readonly string[]> = {
  data: [".json"],
  image: [".png", ".jpg", ".jpeg", ".webp"],
  font: [".ttf", ".otf", ".woff", ".woff2"],
  source: [".typ"],
  preview: [".png", ".jpg", ".pdf"],
  license: [".txt", ".md"],
};

const startsWithBytes = (bytes: Uint8Array, signature: readonly number[]): boolean =>
  bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);

const hasMagic = (asset: TemplateAsset, bytes: Uint8Array): boolean => {
  switch (asset.kind) {
    case "data": {
      if (extensionOf(asset.path) !== ".json") return false;
      try {
        if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return false;
        const parsed = JSON.parse(textDecoder.decode(bytes)) as unknown;
        return TemplateJsonValueSchema.safeParse(parsed).success;
      } catch {
        return false;
      }
    }
    case "image":
      if (extensionOf(asset.path) === ".png") return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (extensionOf(asset.path) === ".webp") return startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWithBytes(bytes.subarray(8), [0x57, 0x45, 0x42, 0x50]);
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
    case "font":
      if (extensionOf(asset.path) === ".ttf") return startsWithBytes(bytes, [0x00, 0x01, 0x00, 0x00]);
      if (extensionOf(asset.path) === ".otf") return startsWithBytes(bytes, [0x4f, 0x54, 0x54, 0x4f]);
      if (extensionOf(asset.path) === ".woff") return startsWithBytes(bytes, [0x77, 0x4f, 0x46, 0x46]);
      return startsWithBytes(bytes, [0x77, 0x4f, 0x46, 0x32]);
    case "preview":
      if (extensionOf(asset.path) === ".pdf") return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
      if (extensionOf(asset.path) === ".png") return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
    case "source":
    case "license":
      return true;
  }
};

const validateAssetPath = (path: string): boolean => {
  const components = path.split("/");
  return components.length <= PATH_DEPTH && components.every((component) => component.length > 0 && component !== "." && component !== "..");
};

const cloneAsset = (asset: TemplateAsset): TemplateAsset => ({
  id: asset.id,
  path: asset.path,
  kind: asset.kind,
  sha256: asset.sha256,
  byteLength: asset.byteLength,
  provenance: {
    origin: asset.provenance.origin,
    revision: asset.provenance.revision,
    license: asset.provenance.license,
    redistribution: asset.provenance.redistribution,
    embedding: asset.provenance.embedding,
  },
});

export interface TemplateAssetSnapshot {
  readonly assets: readonly TemplateAsset[];
  readonly digest: string;
  readAsset(assetId: string): Result<Uint8Array, TemplateArtifactError>;
}

export const createTemplateAssetSnapshot = (
  assets: readonly TemplateAsset[],
  contents: readonly Readonly<{ assetId: string; bytes: Uint8Array }>[],
): Result<TemplateAssetSnapshot, TemplateArtifactError> => {
  if (!Array.isArray(assets) || assets.length < 1 || assets.length > MAX_ASSETS) {
    return failure("INVALID_PACKAGE", "Asset inventory is invalid");
  }
  if (!Array.isArray(contents)) return failure("INVALID_PACKAGE", "Asset contents are invalid");

  const parsedAssets: TemplateAsset[] = [];
  const ids = new Set<string>();
  const paths = new Set<string>();
  const foldedPaths = new Set<string>();
  for (const candidate of assets) {
    const parsed = TemplateAssetSchema.safeParse(candidate);
    if (!parsed.success) {
      const path = typeof candidate === "object" && candidate !== null && "path" in candidate && typeof candidate.path === "string"
        ? candidate.path
        : "";
      return failure(path && !validateAssetPath(path) ? "PATH_INVALID" : "INVALID_PACKAGE", "Asset metadata is invalid");
    }
    const asset = parsed.data;
    if (!validateAssetPath(asset.path)) return failure("PATH_INVALID", "Asset path is invalid");
    if (ids.has(asset.id) || paths.has(asset.path) || foldedPaths.has(asset.path.toLowerCase())) {
      return failure("INVALID_PACKAGE", "Asset IDs and paths must be unique");
    }
    ids.add(asset.id);
    paths.add(asset.path);
    foldedPaths.add(asset.path.toLowerCase());
    if (!expectedExtensions[asset.kind].includes(extensionOf(asset.path))) {
      return failure("UNSUPPORTED_FORMAT", "Asset extension does not match its declared kind");
    }
    parsedAssets.push(cloneAsset(asset));
  }

  const rows = [...parsedAssets]
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)
    .map((asset) => [
      asset.id,
      asset.path,
      asset.kind,
      asset.byteLength,
      asset.sha256,
      [
        asset.provenance.origin,
        asset.provenance.revision,
        asset.provenance.license,
        asset.provenance.redistribution,
        asset.provenance.embedding,
      ],
    ] as const);
  const digestInput = JSON.stringify(["template-assets", rows]);
  if (textEncoder.encode(digestInput).byteLength > MAX_METADATA_BYTES) {
    return failure("LIMIT_EXCEEDED", "Asset metadata exceeds the digest-input byte limit");
  }

  let totalBytes = 0;
  for (const content of contents) {
    if (!content || typeof content.assetId !== "string" || !(content.bytes instanceof Uint8Array)) {
      return failure("INVALID_PACKAGE", "Asset content inventory is invalid");
    }
    if (!ids.has(content.assetId)) return failure("INVALID_PACKAGE", "Asset content inventory does not match metadata");
    if (content.bytes.byteLength > MAX_ASSET_BYTES) {
      return failure("LIMIT_EXCEEDED", "Asset exceeds the per-file byte limit");
    }
    totalBytes += content.bytes.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) return failure("LIMIT_EXCEEDED", "Asset inventory exceeds the aggregate byte limit");
  }
  if (contents.length !== parsedAssets.length || new Set(contents.map((content) => content.assetId)).size !== parsedAssets.length) {
    return failure("INVALID_PACKAGE", "Asset content inventory is incomplete or duplicated");
  }
  const byId = new Map<string, Uint8Array>();
  for (const content of contents) byId.set(content.assetId, new Uint8Array(content.bytes));

  for (const asset of parsedAssets) {
    const bytes = byId.get(asset.id);
    if (!bytes) return failure("INVALID_PACKAGE", "Asset content is missing");
    if (bytes.byteLength !== asset.byteLength) return failure("INTEGRITY_MISMATCH", "Asset byte length does not match its declaration");
    if (digestBytes(bytes) !== asset.sha256) return failure("INTEGRITY_MISMATCH", "Asset digest does not match its declaration");
    if (!hasMagic(asset, bytes)) return failure("UNSUPPORTED_FORMAT", "Asset signature does not match its declaration");
  }

  const digest = digestBytes(textEncoder.encode(digestInput));
  const frozenAssets = deepFreeze(parsedAssets);
  const snapshot: TemplateAssetSnapshot = {
    assets: frozenAssets,
    digest,
    readAsset: (assetId: string): Result<Uint8Array, TemplateArtifactError> => {
      const bytes = byId.get(assetId);
      return bytes ? ok(new Uint8Array(bytes)) : failure("INPUT_INVALID", "Requested asset does not exist");
    },
  };
  return ok(Object.freeze(snapshot));
};
