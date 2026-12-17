import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";
import type { RequestListener, Server } from "node:http";

import { afterEach, describe, expect, it } from "vitest";

import {
  isPermanentPhotoWorkerFailure,
  isTransientPhotoWorkerFailure,
  maxBusyReschedules,
  parseBridgeBundle,
  photoWorkerGate,
  probePhotoWorker,
  runPhotoWorker,
  sanitizePhotoSvg,
} from "../../src/services/photo-treatment-bridge.js";

const SECRET = "bridge-unit-test-secret-that-is-at-least-32-chars";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const EMPTY_SHA256 = createHash("sha256").update(new Uint8Array()).digest("hex");

const report = (artifacts: unknown[] = [], runtimeOverrides: Record<string, unknown> = {}) => ({
  status: "ok",
  job_id: "job-one",
  op: "segment",
  worker_version: "test",
  source_sha256: "a".repeat(64),
  runtime: {
    python_version: "3.12",
    resolved_cut_profile: "stage",
    resolved_mask_source: "fast-union",
    resolved_medium_engine: null,
    vmhwm_mib: 1,
    duration_ms: 1,
    ...runtimeOverrides,
  },
  artifacts,
  failure: null,
});

const bundle = (
  declarations: Array<Record<string, unknown>>,
  payloads: Uint8Array[],
  runtimeOverrides: Record<string, unknown> = {},
): Uint8Array => {
  const reportBytes = new TextEncoder().encode(JSON.stringify(report(declarations, runtimeOverrides)));
  const chunks: Uint8Array[] = [];
  const head = new Uint8Array(4);
  new DataView(head.buffer).setUint32(0, reportBytes.byteLength, false);
  chunks.push(head, reportBytes);
  const count = new Uint8Array(4);
  new DataView(count.buffer).setUint32(0, declarations.length, false);
  chunks.push(count);
  declarations.forEach((declaration, index) => {
    const path = new TextEncoder().encode(String(declaration.rel_path));
    const pathLength = new Uint8Array(4);
    new DataView(pathLength.buffer).setUint32(0, path.byteLength, false);
    const payloadLength = new Uint8Array(8);
    new DataView(payloadLength.buffer).setBigUint64(0, BigInt(payloads[index]!.byteLength), false);
    chunks.push(pathLength, path, payloadLength, payloads[index]!);
  });
  const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

const validDeclaration = () => ({
  kind: "active_mask",
  rel_path: "artifacts/active-mask.png",
  sha256: createHash("sha256").update(PNG).digest("hex"),
  bytes: PNG.byteLength,
  width: 1,
  height: 1,
});

const servers = new Set<Server>();
afterEach(async () => {
  await Promise.all([...servers].map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  servers.clear();
  photoWorkerGate.release();
});

const startServer = async (
  onRequest: RequestListener,
): Promise<string> => {
  const server = createServer(onRequest);
  servers.add(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server has no port");
  return `http://127.0.0.1:${address.port}`;
};

const signedPayload = (
  request: import("node:http").IncomingMessage,
  response: import("node:http").ServerResponse,
  status: number,
  body: Buffer,
  contentType: string,
  tamper = false,
) => {
  const timestamp = request.headers["x-photo-worker-timestamp"];
  const nonce = request.headers["x-photo-worker-nonce"];
  const digest = createHash("sha256").update(body).digest("hex");
  const signature = createHmac("sha256", SECRET)
    .update(`res|v1|${status}|${timestamp}|${nonce}|${digest}`).digest("hex");
  response.writeHead(status, {
    "content-type": contentType,
    "content-length": body.byteLength,
    "x-photo-worker-response-signature": tamper ? "0".repeat(64) : signature,
  });
  response.end(body);
};

const signedJson = (
  request: import("node:http").IncomingMessage,
  response: import("node:http").ServerResponse,
  status: number,
  value: unknown,
  tamper = false,
) => signedPayload(
  request, response, status, Buffer.from(JSON.stringify(value)), "application/json", tamper,
);

describe("photo-treatment framed bridge", () => {
  it("parses a bounded report and verifies each artifact digest and PNG magic", () => {
    const parsed = parseBridgeBundle(bundle([validDeclaration()], [PNG]));
    expect(parsed.report.job_id).toBe("job-one");
    expect(parsed.artifacts).toHaveLength(1);
    expect(parsed.artifacts[0]!.bytes).toEqual(new Uint8Array(PNG));
  });

  it("requires every PNG artifact to be non-empty and genuinely PNG encoded", () => {
    const empty = new Uint8Array();
    expect(() => parseBridgeBundle(bundle([{
      ...validDeclaration(), sha256: createHash("sha256").update(empty).digest("hex"), bytes: 0,
    }], [empty]))).toThrow(expect.objectContaining({ code: "IMAGE_DECODE_FAILED" }));

    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff]);
    expect(() => parseBridgeBundle(bundle([{
      ...validDeclaration(), sha256: createHash("sha256").update(jpeg).digest("hex"), bytes: jpeg.byteLength,
    }], [jpeg]))).toThrow(expect.objectContaining({ code: "IMAGE_DECODE_FAILED" }));
  });

  it("sanitizes SVG artifacts inside the framed bundle", () => {
    const svg = new TextEncoder().encode("<svg><script>alert(1)</script></svg>");
    expect(() => parseBridgeBundle(bundle([{
      kind: "cutout_svg", rel_path: "artifacts/cutpath.svg",
      sha256: createHash("sha256").update(svg).digest("hex"), bytes: svg.byteLength,
    }], [svg]))).toThrow(expect.objectContaining({ code: "SVG_UNSAFE_CONTENT" }));
  });

  it.each([
    [{ resolved_cut_profile: "unknown" }],
    [{ resolved_medium_engine: "unregistered-engine" }],
  ])("rejects unvalidated successful worker runtime enums: %o", (runtime) => {
    expect(() => parseBridgeBundle(bundle([], [], runtime)))
      .toThrow(expect.objectContaining({ code: "WORKER_PROTOCOL_INVALID" }));
  });

  it("fails closed on digest tampering and traversal", () => {
    expect(() => parseBridgeBundle(bundle([{ ...validDeclaration(), sha256: "0".repeat(64) }], [PNG])))
      .toThrow(expect.objectContaining({ code: "BRIDGE_HASH_MISMATCH" }));
    expect(() => parseBridgeBundle(bundle([{ ...validDeclaration(), rel_path: "../mask.png" }], [PNG])))
      .toThrow(expect.objectContaining({ code: "IMAGE_PATH_TRAVERSAL" }));
  });

  it("rejects active and externally linked SVG content", () => {
    expect(sanitizePhotoSvg(new TextEncoder().encode("<svg><path d=\"M0 0\"/></svg>"))).toContain("<svg>");
    for (const source of [
      "<svg><script>alert(1)</script></svg>",
      "<svg><foreignObject/></svg>",
      "<svg onload=\"alert(1)\"></svg>",
      "<svg><a href=\"https://example.com\"/></svg>",
      "<svg><image xlink:href=\"data:image/png;base64,AA\"/></svg>",
      "<svg><svg:script>alert(1)</svg:script></svg>",
      "<svg><xhtml:foreignObject/></svg>",
      "<svg><a href=\"//evil.example/tracking\"/></svg>",
      "<svg><path></svg>",
    ]) {
      expect(() => sanitizePhotoSvg(new TextEncoder().encode(source)))
        .toThrow(expect.objectContaining({ code: "SVG_UNSAFE_CONTENT" }));
    }
  });

  it("classifies unknown failures permanently and network failures transiently", () => {
    expect(isTransientPhotoWorkerFailure("BRIDGE_NETWORK_ERROR")).toBe(true);
    expect(isTransientPhotoWorkerFailure("HTTP_503")).toBe(true);
    expect(isPermanentPhotoWorkerFailure("UNRECOGNIZED_FAILURE")).toBe(true);
    expect(isPermanentPhotoWorkerFailure("WORKER_TIMEOUT")).toBe(true);
    expect(maxBusyReschedules(120)).toBe(24);
    expect(maxBusyReschedules(600)).toBe(120);
  });

  it("uses a strictly non-blocking local gate", () => {
    expect(photoWorkerGate.tryAcquire()).toBe(true);
    expect(photoWorkerGate.tryAcquire()).toBe(false);
    photoWorkerGate.release();
    expect(photoWorkerGate.tryAcquire()).toBe(true);
  });

  it("authenticates health probes and rejects worker timing drift", async () => {
    const url = await startServer((request, response) => {
      expect(request.headers["x-photo-worker-content-sha256"]).toBe(EMPTY_SHA256);
      signedJson(request, response, 200, {
        status: "ok", worker_version: "test", strict_native_engines: true,
        busy: false, max_wall_seconds: 121, lock_timeout_s: 30,
      });
    });
    await expect(probePhotoWorker({
      PHOTO_WORKER_URL: url,
      PHOTO_WORKER_SECRET: SECRET,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    })).rejects.toMatchObject({ code: "PHOTO_WORKER_MISCONFIGURED" });
  });

  it("rejects a missing response signature before parsing report bytes", async () => {
    const url = await startServer((request, response) => {
      if (request.url === "/v1/health") {
        signedJson(request, response, 200, {
          status: "ok", worker_version: "test", strict_native_engines: true,
          busy: false, max_wall_seconds: 120, lock_timeout_s: 30,
        }, true);
        return;
      }
      signedJson(request, response, 200, report());
    });
    await expect(probePhotoWorker({
      PHOTO_WORKER_URL: url,
      PHOTO_WORKER_SECRET: SECRET,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    })).rejects.toMatchObject({ code: "BRIDGE_AUTH_FAILED" });
  });

  it("verifies the response HMAC on job execution, not only health probes", async () => {
    const url = await startServer((request, response) => {
      if (request.url === "/v1/health") {
        signedJson(request, response, 200, {
          status: "ok", worker_version: "test", strict_native_engines: true,
          busy: false, max_wall_seconds: 120, lock_timeout_s: 30,
        });
        return;
      }
      signedPayload(
        request, response, 200, Buffer.from(bundle([], [])), "application/octet-stream", true,
      );
    });
    await expect(runPhotoWorker({
      job: { schema: "snc.photo-job/v1", job_id: "job-one", op: "segment", source_rel_path: "source.png" },
      source: PNG,
      sourceExtension: ".png",
    }, {
      PHOTO_WORKER_URL: url,
      PHOTO_WORKER_SECRET: SECRET,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    })).rejects.toMatchObject({ code: "BRIDGE_AUTH_FAILED" });
  });

  it("classifies a signed unread-body 409 as busy without consuming retries", async () => {
    const url = await startServer((request, response) => {
      if (request.url === "/v1/health") {
        signedJson(request, response, 200, {
          status: "ok", worker_version: "test", strict_native_engines: true,
          busy: false, max_wall_seconds: 120, lock_timeout_s: 30,
        });
        return;
      }
      const body = Buffer.from(JSON.stringify({ code: "WORKER_MUTEX_BUSY" }));
      response.setHeader("Connection", "close");
      signedPayload(request, response, 409, body, "application/json");
    });
    await expect(runPhotoWorker({
      job: { schema: "snc.photo-job/v1", job_id: "job-one", op: "segment", source_rel_path: "source.png" },
      source: PNG,
      sourceExtension: ".png",
    }, {
      PHOTO_WORKER_URL: url,
      PHOTO_WORKER_SECRET: SECRET,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    })).rejects.toMatchObject({ code: "WORKER_MUTEX_BUSY", statusCode: 409 });
  });

  it("turns an ambiguous disconnected upload followed by busy health into a busy result", async () => {
    let healthCalls = 0;
    const url = await startServer((request, response) => {
      if (request.url === "/v1/jobs") {
        request.socket.destroy();
        return;
      }
      healthCalls += 1;
      signedJson(request, response, 200, {
        status: "ok", worker_version: "test", strict_native_engines: true,
        busy: healthCalls > 1, max_wall_seconds: 120, lock_timeout_s: 30,
      });
    });
    await expect(runPhotoWorker({
      job: { schema: "snc.photo-job/v1", job_id: "job-one", op: "segment", source_rel_path: "source.png" },
      source: PNG,
      sourceExtension: ".png",
    }, {
      PHOTO_WORKER_URL: url,
      PHOTO_WORKER_SECRET: SECRET,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    })).rejects.toMatchObject({ code: "WORKER_MUTEX_BUSY" });
    expect(healthCalls).toBe(2);
  });
});
