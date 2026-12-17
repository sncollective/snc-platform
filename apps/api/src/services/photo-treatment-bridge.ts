import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { XMLValidator } from "fast-xml-parser";

import { AppError, PhotoTreatmentWorkerReportSchema } from "@snc/shared";
import type { PhotoTreatmentWorkerArtifact, PhotoTreatmentWorkerReport } from "@snc/shared";
import { z } from "zod";

import { config } from "../config.js";
import type { Config } from "../config.js";
import { detectImage } from "../lib/image-detect.js";

export const MAX_BRIDGE_REQUEST_BYTES = 64 * 1024 * 1024;
export const MAX_BRIDGE_RESPONSE_BYTES = 64 * 1024 * 1024;
export const MAX_REPORT_BYTES = 256 * 1024;
export const MAX_BRIDGE_ARTIFACTS = 32;
export const MAX_SOURCE_BYTES = 32 * 1024 * 1024;
export const MAX_MASK_BYTES = 16 * 1024 * 1024;
export const HEALTH_PROBE_TIMEOUT_MS = 5_000;
export const BUSY_RESCHEDULE_DELAY_SECONDS = 15;

const HealthSchema = z.strictObject({
  status: z.literal("ok"),
  worker_version: z.string().min(1),
  strict_native_engines: z.boolean(),
  busy: z.boolean(),
  max_wall_seconds: z.number().finite().nonnegative(),
  lock_timeout_s: z.number().finite().nonnegative(),
});
export type PhotoWorkerHealth = z.infer<typeof HealthSchema>;

export type PhotoBridgeArtifact = {
  readonly declaration: PhotoTreatmentWorkerArtifact;
  readonly bytes: Uint8Array;
};

export type PhotoBridgeResult = {
  readonly report: PhotoTreatmentWorkerReport;
  readonly artifacts: readonly PhotoBridgeArtifact[];
};

export type PhotoBridgeRequest = {
  readonly job: Record<string, unknown>;
  readonly source: Uint8Array;
  readonly sourceExtension: string;
  readonly maskOverride?: Uint8Array;
  readonly masks?: Readonly<Record<string, Uint8Array>>;
  readonly signal?: AbortSignal;
};

export type PhotoBridgeConfig = Pick<Config,
  | "PHOTO_WORKER_URL"
  | "PHOTO_WORKER_SECRET"
  | "PHOTO_WORKER_WALL_SECONDS"
  | "PHOTO_WORKER_LOCK_TIMEOUT_S"
>;

const TRANSIENT_HTTP_STATUSES = new Set([408, 502, 503, 504]);
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const hmac = (secret: string, value: string): string =>
  createHmac("sha256", secret).update(value, "utf8").digest("hex");
const equalHex = (actual: string, expected: string): boolean => {
  if (!/^[a-f0-9]{64}$/i.test(actual)) return false;
  return timingSafeEqual(Buffer.from(actual.toLowerCase(), "hex"), Buffer.from(expected, "hex"));
};
const bridgeError = (code: string, message: string, statusCode = 502): AppError =>
  new AppError(code, message, statusCode);

const configured = (cfg: PhotoBridgeConfig): cfg is PhotoBridgeConfig & {
  PHOTO_WORKER_URL: string;
  PHOTO_WORKER_SECRET: string;
} => Boolean(cfg.PHOTO_WORKER_URL && cfg.PHOTO_WORKER_SECRET);

const endpoint = (base: string, path: "/v1/health" | "/v1/jobs"): URL => {
  const url = new URL(base.endsWith("/") ? base : `${base}/`);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw bridgeError("PHOTO_WORKER_MISCONFIGURED", "Photo worker URL protocol is not allowed", 503);
  }
  return new URL(path.slice(1), url);
};

const readBoundedBody = async (response: Response): Promise<Uint8Array> => {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > MAX_BRIDGE_RESPONSE_BYTES) {
    throw bridgeError("BRIDGE_RESPONSE_OVERSIZE", "Photo worker response exceeds its byte bound");
  }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BRIDGE_RESPONSE_BYTES) {
      await reader.cancel();
      throw bridgeError("BRIDGE_RESPONSE_OVERSIZE", "Photo worker response exceeds its byte bound");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

type SignedResponse = {
  readonly response: Response;
  readonly bytes: Uint8Array;
};

const signedFetch = async (
  cfg: PhotoBridgeConfig & { PHOTO_WORKER_URL: string; PHOTO_WORKER_SECRET: string },
  method: "GET" | "POST",
  path: "/v1/health" | "/v1/jobs",
  body: Uint8Array | undefined,
  timeoutMs: number,
  parentSignal?: AbortSignal,
  contentType?: string,
): Promise<SignedResponse> => {
  const url = endpoint(cfg.PHOTO_WORKER_URL, path);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = randomBytes(16).toString("hex");
  const contentSha256 = sha256(body ?? new Uint8Array());
  const signature = hmac(
    cfg.PHOTO_WORKER_SECRET,
    `req|v1|${method}|${url.pathname}|${timestamp}|${nonce}|${contentSha256}`,
  );
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = parentSignal ? AbortSignal.any([parentSignal, timeoutSignal]) : timeoutSignal;
  const response = await fetch(url, {
    method,
    headers: {
      "x-photo-worker-timestamp": timestamp,
      "x-photo-worker-nonce": nonce,
      "x-photo-worker-content-sha256": contentSha256,
      "x-photo-worker-signature": signature,
      ...(contentType ? { "content-type": contentType } : {}),
    },
    ...(body ? { body: body as BodyInit } : {}),
    redirect: "error",
    signal,
  });
  const bytes = await readBoundedBody(response);
  const expected = hmac(
    cfg.PHOTO_WORKER_SECRET,
    `res|v1|${response.status}|${timestamp}|${nonce}|${sha256(bytes)}`,
  );
  const actual = response.headers.get("x-photo-worker-response-signature") ?? "";
  if (!equalHex(actual, expected)) {
    throw bridgeError("BRIDGE_AUTH_FAILED", "Photo worker response authentication failed", 502);
  }
  return { response, bytes };
};

/** Probe worker health with a bounded, authenticated, never-cached request. */
export const probePhotoWorker = async (
  cfg: PhotoBridgeConfig = config,
): Promise<PhotoWorkerHealth> => {
  if (!configured(cfg)) throw bridgeError("PHOTO_TREATMENT_NOT_CONFIGURED", "Photo treatment is not configured", 503);
  try {
    const { response, bytes } = await signedFetch(
      cfg, "GET", "/v1/health", undefined, HEALTH_PROBE_TIMEOUT_MS,
    );
    if (!response.ok) throw bridgeError(`HTTP_${response.status}`, "Photo worker health probe failed");
    let health: PhotoWorkerHealth;
    try {
      health = HealthSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
      throw bridgeError("WORKER_PROTOCOL_INVALID", "Photo worker health response is invalid");
    }
    if (health.max_wall_seconds > cfg.PHOTO_WORKER_WALL_SECONDS) {
      throw bridgeError("PHOTO_WORKER_MISCONFIGURED", "Photo worker wall deadline exceeds the API configuration", 503);
    }
    return health;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw bridgeError("BRIDGE_NETWORK_ERROR", "Photo worker health probe failed");
  }
};

const readUint32 = (bytes: Uint8Array, offset: number): number => {
  if (offset + 4 > bytes.byteLength) throw bridgeError("WORKER_PROTOCOL_INVALID", "Truncated bridge frame");
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
};

/** Parse and authenticate every declaration in the worker's binary response bundle. */
export const parseBridgeBundle = (bytes: Uint8Array): PhotoBridgeResult => {
  if (bytes.byteLength > MAX_BRIDGE_RESPONSE_BYTES) {
    throw bridgeError("BRIDGE_RESPONSE_OVERSIZE", "Photo worker response exceeds its byte bound");
  }
  const reportLength = readUint32(bytes, 0);
  if (reportLength > MAX_REPORT_BYTES) {
    throw bridgeError("BRIDGE_RESPONSE_OVERSIZE", "Photo worker report exceeds its byte bound");
  }
  if (4 + reportLength + 4 > bytes.byteLength) {
    throw bridgeError("WORKER_PROTOCOL_INVALID", "Photo worker report frame is truncated");
  }
  let report: PhotoTreatmentWorkerReport;
  try {
    report = PhotoTreatmentWorkerReportSchema.parse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(4, 4 + reportLength))),
    );
  } catch {
    throw bridgeError("WORKER_PROTOCOL_INVALID", "Photo worker report is invalid");
  }
  let offset = 4 + reportLength;
  const count = readUint32(bytes, offset);
  offset += 4;
  if (count > MAX_BRIDGE_ARTIFACTS || count !== report.artifacts.length) {
    throw bridgeError("WORKER_PROTOCOL_INVALID", "Photo worker artifact count is invalid");
  }
  const artifacts: PhotoBridgeArtifact[] = [];
  for (let index = 0; index < count; index += 1) {
    const pathLength = readUint32(bytes, offset);
    offset += 4;
    if (pathLength === 0 || pathLength > 512 || offset + pathLength + 8 > bytes.byteLength) {
      throw bridgeError("WORKER_PROTOCOL_INVALID", "Photo worker artifact path is invalid");
    }
    let relPath: string;
    try {
      relPath = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(offset, offset + pathLength));
    } catch {
      throw bridgeError("WORKER_PROTOCOL_INVALID", "Photo worker artifact path is not UTF-8");
    }
    offset += pathLength;
    if (relPath.includes("..") || relPath.includes("\\") || relPath.startsWith("/")) {
      throw bridgeError("IMAGE_PATH_TRAVERSAL", "Photo worker artifact path is unsafe");
    }
    if (offset + 8 > bytes.byteLength) throw bridgeError("WORKER_PROTOCOL_INVALID", "Truncated artifact length");
    const payloadLengthBig = new DataView(bytes.buffer, bytes.byteOffset + offset, 8).getBigUint64(0, false);
    offset += 8;
    if (payloadLengthBig > BigInt(MAX_BRIDGE_RESPONSE_BYTES) || payloadLengthBig > BigInt(bytes.byteLength - offset)) {
      throw bridgeError("BRIDGE_RESPONSE_OVERSIZE", "Photo worker artifact exceeds its byte bound");
    }
    const payloadLength = Number(payloadLengthBig);
    const payload = bytes.slice(offset, offset + payloadLength);
    offset += payloadLength;
    const declaration = report.artifacts[index]!;
    if (declaration.rel_path !== relPath || declaration.bytes !== payloadLength || declaration.sha256 !== sha256(payload)) {
      throw bridgeError("BRIDGE_HASH_MISMATCH", "Photo worker artifact integrity check failed");
    }
    if (relPath.toLowerCase().endsWith(".png") && detectImage(payload)?.type !== "png") {
      throw bridgeError("IMAGE_DECODE_FAILED", "Photo worker returned an invalid PNG artifact");
    }
    if (relPath.toLowerCase().endsWith(".svg")) sanitizePhotoSvg(payload);
    artifacts.push({ declaration, bytes: payload });
  }
  if (offset !== bytes.byteLength) throw bridgeError("WORKER_PROTOCOL_INVALID", "Trailing bridge response bytes");
  return { report, artifacts };
};

/** Reject active or externally linked SVG content before persistence. */
export const sanitizePhotoSvg = (bytes: Uint8Array): string => {
  if (bytes.byteLength > 2 * 1024 * 1024) throw bridgeError("SVG_BYTE_LIMIT_EXCEEDED", "SVG exceeds its byte bound");
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw bridgeError("SVG_UNSAFE_CONTENT", "SVG must be valid UTF-8");
  }
  const root = source.match(/<svg(?:\s[^>]*)?>/i);
  if (!root || XMLValidator.validate(source) !== true || !/<\/svg>\s*$/i.test(source)
    || /<!DOCTYPE|<!ENTITY/i.test(source)) {
    throw bridgeError("SVG_UNSAFE_CONTENT", "SVG document is not well formed");
  }
  if (/<(?:[a-z0-9_-]+:)?(?:script|foreignObject)(?=[\s>/])/i.test(source)
    || /\son[a-z]+\s*=/i.test(source)
    || /javascript\s*:/i.test(source)
    || /(?:xlink:)?href\s*=\s*["']\s*(?:https?:|data:|\/\/)/i.test(source)) {
    throw bridgeError("SVG_UNSAFE_CONTENT", "SVG contains active or external content");
  }
  return source;
};

/** Whether a worker error should consume a pg-boss retry; unknown codes fail closed. */
export const isTransientPhotoWorkerFailure = (code: string): boolean =>
  code === "BRIDGE_NETWORK_ERROR" || TRANSIENT_HTTP_STATUSES.has(Number(code.replace("HTTP_", "")));

/** Whether an error must fail the DB row without another worker attempt. */
export const isPermanentPhotoWorkerFailure = (code: string): boolean =>
  !isTransientPhotoWorkerFailure(code);

const buildMultipart = (request: PhotoBridgeRequest): Uint8Array => {
  const boundary = `----snc-photo-${randomBytes(16).toString("hex")}`;
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const push = (value: string | Uint8Array): void => {
    parts.push(typeof value === "string" ? encoder.encode(value) : value);
  };
  const add = (name: string, filename: string, contentType: string, bytes: Uint8Array): void => {
    push(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`);
    push(bytes);
    push("\r\n");
  };
  const jobBytes = encoder.encode(JSON.stringify(request.job));
  if (jobBytes.byteLength > MAX_REPORT_BYTES) throw bridgeError("BRIDGE_RESPONSE_OVERSIZE", "Job JSON exceeds its byte bound");
  if (request.source.byteLength > MAX_SOURCE_BYTES) throw bridgeError("IMAGE_TOO_LARGE", "Source image exceeds its byte bound");
  if (!detectImage(request.source)) throw bridgeError("INPUT_INVALID", "Source image format is not supported", 400);
  add("job", "job.json", "application/json", jobBytes);
  add("source", `source${request.sourceExtension}`, "application/octet-stream", request.source);
  if (request.maskOverride) {
    if (request.maskOverride.byteLength > MAX_MASK_BYTES || detectImage(request.maskOverride)?.type !== "png") {
      throw bridgeError("INPUT_INVALID", "Mask override must be a bounded PNG", 400);
    }
    add("mask_override", "mask-override.png", "image/png", request.maskOverride);
  }
  const masks = Object.entries(request.masks ?? {});
  if (masks.length > 8) throw bridgeError("INPUT_INVALID", "Too many staged masks", 400);
  for (const [name, bytes] of masks) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(name) || bytes.byteLength > MAX_MASK_BYTES || detectImage(bytes)?.type !== "png") {
      throw bridgeError("INPUT_INVALID", "Staged mask name or PNG is invalid", 400);
    }
    add(`mask:${name}`, `${name}.png`, "image/png", bytes);
  }
  push(`--${boundary}--\r\n`);
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  if (total > MAX_BRIDGE_REQUEST_BYTES) throw bridgeError("IMAGE_TOO_LARGE", "Bridge request exceeds its byte bound");
  const body = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.byteLength;
  }
  // The worker parses the multipart boundary from Content-Type. Attach it without
  // exposing a mutable global or relying on undici's generated boundary.
  Object.defineProperty(body, "boundary", { value: boundary });
  return body;
};

/** Execute one staged job through the authenticated API-proxied worker bridge. */
export const runPhotoWorker = async (
  request: PhotoBridgeRequest,
  cfg: PhotoBridgeConfig = config,
): Promise<PhotoBridgeResult> => {
  if (!configured(cfg)) throw bridgeError("PHOTO_TREATMENT_NOT_CONFIGURED", "Photo treatment is not configured", 503);
  const health = await probePhotoWorker(cfg);
  if (health.busy) throw bridgeError("WORKER_MUTEX_BUSY", "Photo worker is busy", 409);
  const body = buildMultipart(request);
  const boundary = (body as Uint8Array & { boundary: string }).boundary;
  try {
    const { response, bytes } = await signedFetch(
      cfg,
      "POST",
      "/v1/jobs",
      body,
      (cfg.PHOTO_WORKER_WALL_SECONDS + 30) * 1000,
      request.signal,
      `multipart/form-data; boundary=${boundary}`,
    );
    if (response.status === 409) throw bridgeError("WORKER_MUTEX_BUSY", "Photo worker is busy", 409);
    if (!response.ok) {
      throw bridgeError(`HTTP_${response.status}`, "Photo worker request failed", response.status);
    }
    return parseBridgeBundle(bytes);
  } catch (error) {
    if (error instanceof AppError) throw error;
    const text = error instanceof Error ? `${error.name} ${error.message} ${String(error.cause ?? "")}` : String(error);
    if (/EPIPE|ECONNRESET|UND_ERR_SOCKET|fetch failed/i.test(text)) {
      try {
        const current = await probePhotoWorker(cfg);
        if (current.busy) throw bridgeError("WORKER_MUTEX_BUSY", "Photo worker is busy", 409);
      } catch (probeError) {
        if (probeError instanceof AppError && probeError.code === "WORKER_MUTEX_BUSY") throw probeError;
      }
    }
    throw bridgeError("BRIDGE_NETWORK_ERROR", "Photo worker request failed");
  }
};

/** Strictly non-blocking in-process admission companion to the remote worker mutex. */
export const photoWorkerGate = {
  held: false,
  tryAcquire(): boolean {
    if (this.held) return false;
    this.held = true;
    return true;
  },
  release(): void {
    this.held = false;
  },
};

/** Maximum delayed busy reschedules before a job fails permanently. */
export const maxBusyReschedules = (wallSeconds: number): number =>
  Math.max(20, Math.ceil((wallSeconds * 3) / BUSY_RESCHEDULE_DELAY_SECONDS));
