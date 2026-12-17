import { createHash, createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { Server } from "node:http";

import { and, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { PgBoss } from "pg-boss";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { LookRecipeSchema } from "@snc/shared";
import type { BandPalette, PhotoTreatmentJobResponse } from "@snc/shared";

const SECRET = "integration-photo-worker-secret-at-least-32-chars";
const PREFIX = `test/photo-${randomUUID()}/`;
const QUEUES = {
  segment: `${PREFIX}segment`,
  treat: `${PREFIX}treat`,
  deadLetter: `${PREFIX}dead-letter`,
} as const;
const PNG = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
));
const SOURCE_BYTES = Uint8Array.from([...PNG, ...new TextEncoder().encode(randomUUID())]);
const SOURCE_SHA256 = createHash("sha256").update(SOURCE_BYTES).digest("hex");
const creatorId = randomUUID();
const otherCreatorId = randomUUID();
const ownerId = randomUUID();
const editorId = randomUUID();
const viewerId = randomUUID();
const outsiderId = randomUUID();
const foreignOwnerId = randomUUID();
const adminId = randomUUID();
const userIds = [ownerId, editorId, viewerId, outsiderId, foreignOwnerId, adminId];

let boss: PgBoss;
let bridge: Server;
let bridgeUrl: string;
let nextFailureCode: string | null = null;
let app: Hono;
let db: typeof import("../../src/db/connection.js").db;
let auth: typeof import("../../src/auth/auth.js").auth;
let storage: typeof import("../../src/storage/index.js").storage;
let services: typeof import("../../src/services/photo-treatment.js");
let handlers: typeof import("../../src/jobs/handlers/photo-treatment.js");
let schema: typeof import("../../src/db/schema/photo-treatment.schema.js");
let librarySchema: typeof import("../../src/db/schema/library.schema.js");
let creatorSchema: typeof import("../../src/db/schema/creator.schema.js");
let userSchema: typeof import("../../src/db/schema/user.schema.js");
let sourceAssetId: string;
let sourceKey: string;
const palette: BandPalette = {
  schema: "snc.band-palette/v1",
  id: "integration-palette",
  label: "Integration palette",
  tokens: {
    ink: { primary: { $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" } } },
    paper: {
      stock: { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
      pulp: { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
    },
  },
  swatches: [
    { id: "black", label: "Black", $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" } },
    { id: "white", label: "White", $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
  ],
};

const sign = (value: string): string => createHmac("sha256", SECRET).update(value).digest("hex");
const stream = (bytes: Uint8Array): ReadableStream<Uint8Array> => new ReadableStream({
  start(controller) { controller.enqueue(bytes); controller.close(); },
});
const artifact = (kind: string, relPath: string, bytes: Uint8Array) => ({
  kind,
  rel_path: relPath,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  bytes: bytes.byteLength,
  ...(bytes === PNG ? { width: 1, height: 1 } : {}),
});
const responseBundle = (job: { job_id: string; op: "segment" | "treat"; detect_candidates?: boolean }) => {
  const telemetry = new TextEncoder().encode(JSON.stringify({ provider: "stub" }));
  const candidates = new TextEncoder().encode(JSON.stringify([{
    id: "subject-1", label: "person", score: 1, bbox_xyxy: [0, 0, 1, 1], default_selected: true,
  }]));
  const manifest = new TextEncoder().encode(JSON.stringify({ schema: "snc.photo-treatment-artifact/v1" }));
  const svg = new TextEncoder().encode("<svg><path d=\"M0 0L1 1\"/></svg>");
  const declarations = job.op === "segment"
    ? job.detect_candidates
      ? [artifact("candidates", "artifacts/candidates.json", candidates)]
      : [
          artifact("active_mask", "artifacts/active-mask.png", PNG),
          artifact("raw_mask", "artifacts/raw-u2net.png", PNG),
          artifact("telemetry", "artifacts/telemetry.json", telemetry),
        ]
    : [
        artifact("subject_cutout", "artifacts/subject-cutout.png", PNG),
        artifact("manifest", "artifacts/subject-cutout.json", manifest),
        artifact("cutout_svg", "artifacts/subject-cutout-cutpath.svg", svg),
      ];
  const payloads: Uint8Array[] = job.op === "segment"
    ? job.detect_candidates ? [candidates] : [PNG, PNG, telemetry]
    : [PNG, manifest, svg];
  const report = {
    status: "ok",
    job_id: job.job_id,
    op: job.op,
    worker_version: "integration-stub",
    source_sha256: SOURCE_SHA256,
    runtime: {
      python_version: "3.12", resolved_cut_profile: "stage", resolved_mask_source: "stub",
      resolved_medium_engine: job.op === "treat" ? "numpy" : null, vmhwm_mib: 1, duration_ms: 1,
    },
    artifacts: declarations,
    failure: null,
  };
  const reportBytes = new TextEncoder().encode(JSON.stringify(report));
  const chunks: Buffer[] = [];
  const uint32 = (value: number) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(value);
    return bytes;
  };
  chunks.push(uint32(reportBytes.byteLength), Buffer.from(reportBytes), uint32(declarations.length));
  declarations.forEach((declaration, index) => {
    const path = Buffer.from(String(declaration.rel_path));
    const length = Buffer.alloc(8);
    length.writeBigUInt64BE(BigInt(payloads[index]!.byteLength));
    chunks.push(uint32(path.byteLength), path, length, Buffer.from(payloads[index]!));
  });
  return Buffer.concat(chunks);
};

const failureBundle = (job: { job_id: string; op: "segment" | "treat" }, code: string): Buffer => {
  const report = {
    status: "failure", job_id: job.job_id, op: job.op, worker_version: "integration-stub",
    source_sha256: SOURCE_SHA256,
    runtime: {
      python_version: "3.12", resolved_cut_profile: "stage", resolved_mask_source: "none",
      resolved_medium_engine: null, vmhwm_mib: 1, duration_ms: 1,
    },
    artifacts: [], failure: { code, message: "Deterministic stub failure", details: {} },
  };
  const bytes = Buffer.from(JSON.stringify(report));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(bytes.byteLength);
  const count = Buffer.alloc(4);
  return Buffer.concat([length, bytes, count]);
};

const startBridge = async (): Promise<void> => {
  bridge = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks);
      const timestamp = String(request.headers["x-photo-worker-timestamp"]);
      const nonce = String(request.headers["x-photo-worker-nonce"]);
      const respond = (status: number, payload: Buffer, contentType: string) => {
        const signature = sign(`res|v1|${status}|${timestamp}|${nonce}|${createHash("sha256").update(payload).digest("hex")}`);
        response.writeHead(status, {
          "content-type": contentType,
          "content-length": payload.byteLength,
          "x-photo-worker-response-signature": signature,
        });
        response.end(payload);
      };
      if (request.url === "/v1/health") {
        respond(200, Buffer.from(JSON.stringify({
          status: "ok", worker_version: "integration-stub", strict_native_engines: true,
          busy: false, max_wall_seconds: 120, lock_timeout_s: 30,
        })), "application/json");
        return;
      }
      const text = body.toString("latin1");
      const jobMarker = text.indexOf("name=\"job\"");
      const jsonStart = text.indexOf("\r\n\r\n", jobMarker) + 4;
      const jsonEnd = text.indexOf("\r\n--", jsonStart);
      const job = JSON.parse(text.slice(jsonStart, jsonEnd)) as {
        job_id: string; op: "segment" | "treat"; detect_candidates?: boolean;
      };
      if (nextFailureCode) {
        const code = nextFailureCode;
        nextFailureCode = null;
        respond(200, failureBundle(job, code), "application/octet-stream");
        return;
      }
      respond(200, responseBundle(job), "application/octet-stream");
    });
  });
  await new Promise<void>((resolve) => bridge.listen(0, "127.0.0.1", resolve));
  const address = bridge.address();
  if (!address || typeof address === "string") throw new Error("Bridge has no port");
  bridgeUrl = `http://127.0.0.1:${address.port}`;
};

const signInAs = (userId: string | null): void => {
  if (!userId) {
    vi.spyOn(auth.api, "getSession").mockResolvedValue(null);
    return;
  }
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId, name: "Photo integration user", email: `${userId}@example.test`, emailVerified: true,
      image: null, createdAt: now, updatedAt: now,
    },
    session: {
      id: randomUUID(), userId, token: randomUUID(), expiresAt: new Date(now.getTime() + 60_000),
      createdAt: now, updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
};

const waitForJob = async (id: string, status: string): Promise<PhotoTreatmentJobResponse> => {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const [row] = await db.select().from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, id));
    if (row?.status === status) return services.serializePhotoJob(row);
    if (row?.status === "failed") throw new Error(`${row.errorCode}: ${row.errorMessage}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const [row] = await db.select().from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, id));
  throw new Error(`Timed out waiting for ${id} to reach ${status}: ${JSON.stringify(row)}`);
};

beforeAll(async () => {
  await startBridge();
  const configModule = await import("../../src/config.js");
  const actualConfig = configModule.config;
  vi.doMock("../../src/config.js", () => ({
    ...configModule,
    config: {
      ...actualConfig,
      PHOTO_WORKER_URL: bridgeUrl,
      PHOTO_WORKER_SECRET: SECRET,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    },
  }));
  const actualQueues = (await import("../../src/jobs/queue-names.js")).JOB_QUEUES;
  vi.doMock("../../src/jobs/queue-names.js", () => ({
    JOB_QUEUES: {
      ...actualQueues,
      PHOTO_SEGMENT: QUEUES.segment,
      PHOTO_TREAT: QUEUES.treat,
      PHOTO_DEAD_LETTER: QUEUES.deadLetter,
    },
  }));
  boss = new PgBoss({ connectionString: actualConfig.DATABASE_URL, schema: "pgboss", schedule: false });
  await boss.start();
  vi.doMock("../../src/jobs/boss.js", () => ({ getBoss: () => boss }));

  ({ db } = await import("../../src/db/connection.js"));
  ({ auth } = await import("../../src/auth/auth.js"));
  ({ storage } = await import("../../src/storage/index.js"));
  services = await import("../../src/services/photo-treatment.js");
  schema = await import("../../src/db/schema/photo-treatment.schema.js");
  librarySchema = await import("../../src/db/schema/library.schema.js");
  creatorSchema = await import("../../src/db/schema/creator.schema.js");
  userSchema = await import("../../src/db/schema/user.schema.js");
  handlers = await import("../../src/jobs/handlers/photo-treatment.js");
  const { photoTreatmentRoutes } = await import("../../src/routes/photo-treatment.routes.js");
  const { errorHandler } = await import("../../src/middleware/error-handler.js");
  app = new Hono();
  app.onError(errorHandler);
  app.route("/api/creators", photoTreatmentRoutes);

  await boss.createQueue(QUEUES.deadLetter, { retryLimit: 0, expireInSeconds: 60 });
  const options = services.photoQueueOptions();
  await boss.createQueue(QUEUES.segment, options);
  await boss.updateQueue(QUEUES.segment, options);
  await boss.createQueue(QUEUES.treat, options);
  await boss.updateQueue(QUEUES.treat, options);
  await boss.work(QUEUES.segment, { localConcurrency: 1 }, (jobs) =>
    handlers.handlePhotoSegment(jobs as [Parameters<typeof handlers.handlePhotoSegment>[0][0]], boss));
  await boss.work(QUEUES.treat, { localConcurrency: 1 }, (jobs) =>
    handlers.handlePhotoTreat(jobs as [Parameters<typeof handlers.handlePhotoTreat>[0][0]], boss));
  await boss.work(QUEUES.deadLetter, { localConcurrency: 1 }, (jobs) =>
    handlers.handlePhotoDeadLetter(jobs as [Parameters<typeof handlers.handlePhotoDeadLetter>[0][0]]));

  const now = new Date();
  await db.insert(userSchema.users).values(userIds.map((id) => ({
    id, name: id, email: `${id}@example.test`, emailVerified: true, createdAt: now, updatedAt: now,
  })));
  await db.insert(userSchema.userRoles).values({ userId: adminId, role: "admin" });
  await db.insert(creatorSchema.creatorProfiles).values([
    { id: creatorId, displayName: "Photo integration creator" },
    { id: otherCreatorId, displayName: "Other photo integration creator" },
  ]);
  await db.insert(creatorSchema.creatorMembers).values([
    { creatorId, userId: ownerId, role: "owner" },
    { creatorId, userId: editorId, role: "editor" },
    { creatorId, userId: viewerId, role: "viewer" },
    { creatorId: otherCreatorId, userId: foreignOwnerId, role: "owner" },
  ]);
  const uploaded = await storage.upload(`library/${SOURCE_SHA256.slice(0, 2)}/${SOURCE_SHA256}.png`, stream(SOURCE_BYTES), {
    contentType: "image/png", contentLength: SOURCE_BYTES.byteLength,
  });
  if (!uploaded.ok) throw uploaded.error;
  sourceKey = uploaded.value.key;
  sourceAssetId = randomUUID();
  await db.insert(librarySchema.contentBlobs).values({
    sha256: SOURCE_SHA256, storageKey: sourceKey, mimeType: "image/png", size: SOURCE_BYTES.byteLength, width: 1, height: 1,
  });
  await db.insert(librarySchema.contentAssets).values({
    id: sourceAssetId, blobSha256: SOURCE_SHA256, creatorId, sharing: "private",
  });
}, 30_000);

afterEach(() => {
  vi.resetModules();
});

afterAll(async () => {
  if (!schema) {
    await boss.stop();
    await new Promise<void>((resolve) => bridge.close(() => resolve()));
    return;
  }
  const artifactRows = await db.select({ artifacts: schema.photoTreatmentJobs.artifacts }).from(schema.photoTreatmentJobs)
    .where(inArray(schema.photoTreatmentJobs.creatorId, [creatorId, otherCreatorId]));
  const masks = await db.select({ key: schema.photoMaskOverrides.maskKey }).from(schema.photoMaskOverrides)
    .where(inArray(schema.photoMaskOverrides.creatorId, [creatorId, otherCreatorId]));
  const cached = await db.select({ active: schema.photoSegmentations.activeMaskKey, raw: schema.photoSegmentations.rawMaskKeys })
    .from(schema.photoSegmentations).where(eq(schema.photoSegmentations.sourceSha256, SOURCE_SHA256));
  const keys = new Set<string>([sourceKey, ...masks.map((row) => row.key)]);
  for (const row of artifactRows) for (const item of row.artifacts) keys.add(item.key);
  for (const row of cached) {
    keys.add(row.active);
    for (const key of Object.values(row.raw)) keys.add(key);
  }
  for (const key of keys) await storage.delete(key);
  await db.delete(creatorSchema.creatorProfiles).where(inArray(creatorSchema.creatorProfiles.id, [creatorId, otherCreatorId]));
  await db.delete(librarySchema.contentBlobs).where(eq(librarySchema.contentBlobs.sha256, SOURCE_SHA256));
  await db.delete(userSchema.users).where(inArray(userSchema.users.id, userIds));
  await boss.stop();
  for (const queue of Object.values(QUEUES)) await boss.deleteQueue(queue);
  await new Promise<void>((resolve) => bridge.close(() => resolve()));
});

describe("photo-treatment real-service integration", () => {
  it("enforces authentication, roles, tenant reads, and the default-palette constraint", async () => {
    const jobsPath = `/api/creators/${creatorId}/photo-treatments/jobs`;
    signInAs(null);
    expect((await app.request(jobsPath)).status).toBe(401);
    signInAs(viewerId);
    expect((await app.request(jobsPath)).status).toBe(200);
    signInAs(outsiderId);
    expect((await app.request(jobsPath)).status).toBe(404);

    const palettePath = `/api/creators/${creatorId}/photo-treatments/palettes`;
    const body = (slug: string, isDefault: boolean) => JSON.stringify({
      slug, label: slug, palette: { ...palette, id: slug }, isDefault,
    });
    signInAs(viewerId);
    expect((await app.request(palettePath, {
      method: "POST", headers: { "content-type": "application/json" }, body: body("viewer-refused", false),
    })).status).toBe(403);
    signInAs(outsiderId);
    expect((await app.request(palettePath, {
      method: "POST", headers: { "content-type": "application/json" }, body: body("outsider-refused", false),
    })).status).toBe(403);
    signInAs(editorId);
    expect((await app.request(palettePath, {
      method: "POST", headers: { "content-type": "application/json" }, body: body("editor-default", true),
    })).status).toBe(201);
    signInAs(adminId);
    expect((await app.request(palettePath, {
      method: "POST", headers: { "content-type": "application/json" }, body: body("admin-default", true),
    })).status).toBe(201);
    const palettes = await services.listCreatorBandPalettes(creatorId);
    expect(palettes.ok && palettes.value.filter((entry) => entry.isDefault)).toHaveLength(1);
    const foreign = await services.createCreatorBandPalette(otherCreatorId, {
      slug: "other", label: "Other", palette, isDefault: false,
    });
    expect(foreign.ok).toBe(true);
    const duplicate = await services.createCreatorBandPalette(creatorId, {
      slug: "admin-default", label: "Duplicate", palette, isDefault: false,
    });
    expect(duplicate).toMatchObject({ ok: false, error: { statusCode: 409 } });
    const crossTenant = await services.updateCreatorBandPalette(creatorId, randomUUID(), {
      slug: "missing", label: "Missing", palette, isDefault: false,
    });
    expect(crossTenant).toMatchObject({ ok: false, error: { statusCode: 404 } });
  });

  it("runs cold chaining, cache reuse, candidates, prompts, and SVG delivery through real queues and storage", async () => {
    const createdPalette = await services.createCreatorBandPalette(creatorId, {
      slug: "treatment-default", label: "Treatment default", palette, isDefault: true,
    });
    expect(createdPalette.ok).toBe(true);
    const recipe = LookRecipeSchema.parse({
      schema: "snc.look-recipe/v1", recipe_id: "integration-treatment", tier: "print_promo_hero", max_px: 256,
      model_profile: "fast-union", segmentation_provider: "rembg", cut_profile: "stage", medium: "brand-photo",
      medium_color: "auto", medium_engine: "numpy", cut_mode: "scissor", matte_mode: "none", matte_color: "auto",
      emit_svg: true, palette_ref: "treatment-default",
      seed_input: { user_seed: 42, source_sha256: SOURCE_SHA256, canonical_variant_key: "integration-treatment" },
      dials: {},
    });
    const actor = { creatorId, isAdmin: false };
    const cold = await services.createPhotoTreatmentJob(boss, actor, ownerId, { assetId: sourceAssetId, recipe });
    expect(cold.ok).toBe(true);
    if (!cold.ok) return;
    const [chainedRow] = await db.select({ chain: schema.photoTreatmentJobs.chainTreatJobId })
      .from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, cold.value.id));
    expect(chainedRow?.chain).toBe(cold.value.id);
    const completed = await waitForJob(cold.value.id, "completed");
    expect(completed.artifacts.map((entry) => entry.kind)).toEqual(
      expect.arrayContaining(["subject_cutout", "active_mask", "manifest", "cutout_svg"]),
    );
    expect(await db.select().from(schema.photoSegmentations).where(eq(schema.photoSegmentations.sourceSha256, SOURCE_SHA256)))
      .toHaveLength(1);
    for (const entry of completed.artifacts) expect((await storage.head(entry.key)).ok).toBe(true);

    const cached = await services.createPhotoTreatmentJob(boss, actor, ownerId, { assetId: sourceAssetId, recipe });
    expect(cached.ok).toBe(true);
    if (!cached.ok) return;
    expect(cached.value.segmentationId).not.toBeNull();
    await waitForJob(cached.value.id, "completed");

    const candidates = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, true);
    expect(candidates.ok).toBe(true);
    if (!candidates.ok) return;
    const candidateResult = await waitForJob(candidates.value.id, "completed");
    expect(candidateResult.candidates?.[0]).toMatchObject({ id: "subject-1", default_selected: true });

    const prompted = await services.createPhotoPromptJob(boss, actor, ownerId, sourceAssetId, {
      include_boxes: [[0, 0, 1, 1]], exclude_boxes: [], positive_points: [], negative_points: [],
    });
    expect(prompted.ok).toBe(true);
    if (!prompted.ok) return;
    await waitForJob(prompted.value.id, "completed");
    const [override] = await db.select().from(schema.photoMaskOverrides).where(and(
      eq(schema.photoMaskOverrides.creatorId, creatorId), eq(schema.photoMaskOverrides.assetId, sourceAssetId),
    ));
    expect(override).toMatchObject({ origin: "prompts", maskSha256: createHash("sha256").update(PNG).digest("hex") });
    expect(await db.select().from(schema.photoSegmentations).where(eq(schema.photoSegmentations.sourceSha256, SOURCE_SHA256)))
      .toHaveLength(1);

    const svgIndex = completed.artifacts.findIndex((entry) => entry.kind === "cutout_svg");
    signInAs(viewerId);
    const svg = await app.request(`/api/creators/${creatorId}/photo-treatments/jobs/${completed.id}/artifacts/${svgIndex}`);
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-disposition")).toBe("attachment; filename=\"subject-cutout-cutpath.svg\"");
    expect(svg.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(svg.headers.get("x-content-type-options")).toBe("nosniff");
    signInAs(foreignOwnerId);
    expect((await app.request(`/api/creators/${creatorId}/photo-treatments/jobs/${completed.id}`)).status).toBe(404);
  }, 30_000);

  it("marks deterministic worker failures without retrying and recovers dead-letter rows", async () => {
    const actor = { creatorId, isAdmin: false };
    nextFailureCode = "WORKER_TIMEOUT";
    const dispatched = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, false);
    expect(dispatched.ok).toBe(true);
    if (!dispatched.ok) return;
    const failed = await waitForJob(dispatched.value.id, "failed");
    expect(failed.errorCode).toBe("WORKER_TIMEOUT");

    const rootId = randomUUID();
    const chainedId = randomUUID();
    await db.insert(schema.photoTreatmentJobs).values([{
      id: rootId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "segment", status: "running", requestPayload: {},
    }, {
      id: chainedId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      chainTreatJobId: chainedId, op: "treat", status: "queued", requestPayload: {},
    }]);
    await handlers.handlePhotoDeadLetter([{
      id: randomUUID(), data: { photoJobId: rootId, creatorId, chainTreatJobId: chainedId, busyReschedules: 0 },
    } as Parameters<typeof handlers.handlePhotoDeadLetter>[0][0]]);
    const recovered = await db.select().from(schema.photoTreatmentJobs)
      .where(inArray(schema.photoTreatmentJobs.id, [rootId, chainedId]));
    expect(recovered.every((row) => row.status === "failed" && row.errorCode === "JOB_EXPIRED_OR_EXHAUSTED")).toBe(true);
  }, 15_000);

  it("cleans queued rows when enqueue returns null and enforces the root in-flight cap", async () => {
    const actor = { creatorId, isAdmin: false };
    const nullBoss = { send: vi.fn().mockResolvedValue(null) } as unknown as PgBoss;
    const enqueue = await services.createPhotoSegmentJob(nullBoss, actor, ownerId, {
      assetId: sourceAssetId, modelProfile: "fast-union", segmentationProvider: "rembg", cutProfile: "auto",
    });
    expect(enqueue).toMatchObject({ ok: false, error: { code: "ENQUEUE_FAILED", statusCode: 503 } });
    const [failed] = await db.select().from(schema.photoTreatmentJobs).where(and(
      eq(schema.photoTreatmentJobs.creatorId, creatorId),
      eq(schema.photoTreatmentJobs.errorCode, "ENQUEUE_FAILED"),
    ));
    expect(failed?.status).toBe("failed");

    const seeded = [randomUUID(), randomUUID(), randomUUID()];
    await db.insert(schema.photoTreatmentJobs).values(seeded.map((id) => ({
      id, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "segment" as const, status: "queued" as const, requestPayload: {},
    })));
    const limited = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, false);
    expect(limited).toMatchObject({ ok: false, error: { code: "PHOTO_TREATMENT_IN_FLIGHT_LIMIT", statusCode: 429 } });
    await db.update(schema.photoTreatmentJobs).set({ status: "failed", completedAt: new Date() })
      .where(inArray(schema.photoTreatmentJobs.id, seeded));
  });

  it("validates real PNG mask uploads and removes both the row and object", async () => {
    const path = `/api/creators/${creatorId}/photo-treatments/assets/${sourceAssetId}/mask`;
    signInAs(editorId);
    const spoof = new FormData();
    spoof.set("file", new File([new Uint8Array([1, 2, 3])], "mask.png", { type: "image/png" }));
    expect((await app.request(path, { method: "PUT", body: spoof })).status).toBe(400);
    const valid = new FormData();
    valid.set("file", new File([PNG], "mask.png", { type: "image/png" }));
    const uploaded = await app.request(path, { method: "PUT", body: valid });
    expect(uploaded.status).toBe(200);
    expect((await storage.head(`creators/${creatorId}/press/masks/${sourceAssetId}.png`)).ok).toBe(true);
    expect((await app.request(path, { method: "DELETE" })).status).toBe(204);
    expect((await storage.head(`creators/${creatorId}/press/masks/${sourceAssetId}.png`)).ok).toBe(false);
  });
});
