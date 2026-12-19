import { createHash, createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { Server } from "node:http";

import { and, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { Hono } from "hono";
import { PgBoss } from "pg-boss";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { DEFAULT_PRESS_CONTENT, LookRecipeSchema } from "@snc/shared";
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
const FOREIGN_BYTES = Uint8Array.from([...PNG, ...new TextEncoder().encode(randomUUID())]);
const FOREIGN_SHA256 = createHash("sha256").update(FOREIGN_BYTES).digest("hex");
const creatorId = randomUUID();
const otherCreatorId = randomUUID();
const ownerId = "photo-int-owner";
const editorId = "photo-int-editor";
const viewerId = "photo-int-viewer";
const outsiderId = "photo-int-outsider";
const foreignOwnerId = "photo-int-foreign-owner";
const adminId = "photo-int-admin";
const userIds = [ownerId, editorId, viewerId, outsiderId, foreignOwnerId, adminId];

let boss: PgBoss;
let bridge: Server;
let bridgeUrl: string;
let nextFailureCode: string | null = null;
let nextRuntimeOverride: Record<string, unknown> | null = null;
let nextFrameDimensions: { width: number; height: number } | null = null;
let healthBusy = false;
let nextHttpStatus: number | null = null;
let treatBarrier: Promise<void> | null = null;
const workerJobs: Array<Record<string, unknown>> = [];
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
let foreignSourceAssetId: string;
let foreignSourceKey: string;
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

const makeRecipe = (overrides: Record<string, unknown> = {}) => LookRecipeSchema.parse({
  schema: "snc.look-recipe/v1", recipe_id: "integration-treatment", tier: "print_promo_hero", max_px: 256,
  model_profile: "fast-union", segmentation_provider: "rembg", cut_profile: "stage", medium: "brand-photo",
  medium_color: "auto", medium_engine: "numpy", cut_mode: "scissor", matte_mode: "none", matte_color: "auto",
  emit_svg: true, palette_ref: "treatment-default",
  seed_input: { user_seed: 42, source_sha256: SOURCE_SHA256, canonical_variant_key: "integration-treatment" },
  dials: {},
  ...overrides,
});

const sign = (value: string): string => createHmac("sha256", SECRET).update(value).digest("hex");
const stream = (bytes: Uint8Array): ReadableStream<Uint8Array> => new ReadableStream({
  start(controller) { controller.enqueue(bytes); controller.close(); },
});
const artifact = (kind: string, relPath: string, bytes: Uint8Array) => ({
  kind,
  rel_path: relPath,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  bytes: bytes.byteLength,
  ...(bytes === PNG ? (nextFrameDimensions ?? { width: 1, height: 1 }) : {}),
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
  const runtimeOverride = nextRuntimeOverride;
  nextRuntimeOverride = null;
  const report = {
    status: "ok",
    job_id: job.job_id,
    op: job.op,
    worker_version: "integration-stub",
    source_sha256: SOURCE_SHA256,
    runtime: {
      python_version: "3.12", resolved_cut_profile: "stage", resolved_mask_source: "stub",
      resolved_medium_engine: job.op === "treat" ? "numpy" : null, vmhwm_mib: 1, duration_ms: 1,
      ...runtimeOverride,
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
      void (async () => {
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
          busy: healthBusy, max_wall_seconds: 120, lock_timeout_s: 30,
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
      workerJobs.push(job);
      if (nextHttpStatus) {
        const status = nextHttpStatus;
        nextHttpStatus = null;
        respond(status, Buffer.from(JSON.stringify({ code: "WORKER_MUTEX_BUSY" })), "application/json");
        return;
      }
      if (nextFailureCode) {
        const code = nextFailureCode;
        nextFailureCode = null;
        respond(200, failureBundle(job, code), "application/octet-stream");
        return;
      }
      if (job.op === "treat" && treatBarrier) {
        const barrier = treatBarrier;
        treatBarrier = null;
        await barrier;
      }
      respond(200, responseBundle(job), "application/octet-stream");
      })().catch(() => {
        if (!response.headersSent) response.writeHead(500);
        response.end();
      });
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

const PHOTO_CREATOR_NAMES = ["Photo integration creator", "Other photo integration creator"] as const;

/** Run every cleanup step, preserving all failures without skipping later resources. */
const runCleanupSteps = async (steps: ReadonlyArray<() => Promise<void>>): Promise<void> => {
  const errors: unknown[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) throw new AggregateError(errors, "Photo integration cleanup failed");
};

/** Delete fixture rows and every storage object they reference, even when one step fails. */
const cleanupPhotoFixtureCreators = async (
  creatorIds: readonly string[],
  options: { readonly sweepAllFixtureUsers: boolean },
): Promise<void> => {
  const keys = new Set<string>();
  const blobSha256s = new Set<string>([SOURCE_SHA256, FOREIGN_SHA256]);
  if (sourceKey) keys.add(sourceKey);
  if (foreignSourceKey) keys.add(foreignSourceKey);

  await runCleanupSteps([
    async () => {
      if (creatorIds.length === 0) return;
      const [artifactRows, masks, assets] = await Promise.all([
        db.select({ artifacts: schema.photoTreatmentJobs.artifacts }).from(schema.photoTreatmentJobs)
          .where(inArray(schema.photoTreatmentJobs.creatorId, [...creatorIds])),
        db.select({ key: schema.photoMaskOverrides.maskKey }).from(schema.photoMaskOverrides)
          .where(inArray(schema.photoMaskOverrides.creatorId, [...creatorIds])),
        db.select({ sha256: librarySchema.contentAssets.blobSha256 }).from(librarySchema.contentAssets)
          .where(inArray(librarySchema.contentAssets.creatorId, [...creatorIds])),
      ]);
      for (const row of artifactRows) for (const item of row.artifacts) keys.add(item.key);
      for (const row of masks) keys.add(row.key);
      for (const row of assets) blobSha256s.add(row.sha256);

      const hashes = [...blobSha256s];
      const [cached, blobs] = await Promise.all([
        db.select({ active: schema.photoSegmentations.activeMaskKey, raw: schema.photoSegmentations.rawMaskKeys })
          .from(schema.photoSegmentations).where(inArray(schema.photoSegmentations.sourceSha256, hashes)),
        db.select({ key: librarySchema.contentBlobs.storageKey }).from(librarySchema.contentBlobs)
          .where(inArray(librarySchema.contentBlobs.sha256, hashes)),
      ]);
      for (const row of cached) {
        keys.add(row.active);
        for (const key of Object.values(row.raw)) keys.add(key);
      }
      for (const row of blobs) keys.add(row.key);
    },
    async () => {
      // `storage.delete` answers with a Result instead of rejecting, so an `err` must be
      // surfaced here or a stranded object would survive the sweep unnoticed.
      const failures: Error[] = [];
      await Promise.all([...keys].map(async (key) => {
        const result = await storage.delete(key);
        if (!result.ok) failures.push(new Error(`Failed to delete ${key}: ${result.error.message}`));
      }));
      if (failures.length > 0) throw new AggregateError(failures, "Photo integration storage cleanup failed");
    },
    async () => {
      if (creatorIds.length === 0) return;
      await db.delete(creatorSchema.creatorProfiles)
        .where(inArray(creatorSchema.creatorProfiles.id, [...creatorIds]));
    },
    async () => {
      await db.delete(librarySchema.contentBlobs)
        .where(inArray(librarySchema.contentBlobs.sha256, [...blobSha256s]));
    },
    async () => {
      const predicate = options.sweepAllFixtureUsers
        ? like(userSchema.users.email, "photo-int-%@example.test")
        : inArray(userSchema.users.id, userIds);
      await db.delete(userSchema.users).where(predicate);
    },
  ]);
};

const closeBridge = async (): Promise<void> => {
  if (!bridge?.listening) return;
  await new Promise<void>((resolve) => bridge.close(() => resolve()));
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

  // Sweep a previously interrupted run before the deterministic fixture ids are inserted:
  // its creators, their blobs and storage objects, and every photo-int-* user.
  const strandedCreators = await db.select({ id: creatorSchema.creatorProfiles.id })
    .from(creatorSchema.creatorProfiles)
    .where(inArray(creatorSchema.creatorProfiles.displayName, [...PHOTO_CREATOR_NAMES]));
  await cleanupPhotoFixtureCreators(
    strandedCreators.map((row) => row.id),
    { sweepAllFixtureUsers: true },
  );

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
  const foreignUploaded = await storage.upload(`library/${FOREIGN_SHA256.slice(0, 2)}/${FOREIGN_SHA256}.png`, stream(FOREIGN_BYTES), {
    contentType: "image/png", contentLength: FOREIGN_BYTES.byteLength,
  });
  if (!foreignUploaded.ok) throw foreignUploaded.error;
  foreignSourceKey = foreignUploaded.value.key;
  sourceAssetId = randomUUID();
  await db.insert(librarySchema.contentBlobs).values({
    sha256: SOURCE_SHA256, storageKey: sourceKey, mimeType: "image/png", size: SOURCE_BYTES.byteLength, width: 1, height: 1,
  });
  await db.insert(librarySchema.contentAssets).values({
    id: sourceAssetId, blobSha256: SOURCE_SHA256, creatorId, sharing: "private",
  });
  await db.insert(librarySchema.contentBlobs).values({
    sha256: FOREIGN_SHA256, storageKey: foreignSourceKey, mimeType: "image/png",
    size: FOREIGN_BYTES.byteLength, width: 1, height: 1,
  });
  foreignSourceAssetId = randomUUID();
  await db.insert(librarySchema.contentAssets).values({
    id: foreignSourceAssetId, blobSha256: FOREIGN_SHA256, creatorId: otherCreatorId, sharing: "private",
  });
}, 30_000);

afterEach(() => {
  vi.resetModules();
});

// Every resource is released even when an earlier step fails, so an interrupted or failing
// run still leaves no fixture creator, blob, storage object, user, queue or bridge behind.
afterAll(async () => {
  const steps: Array<() => Promise<void>> = [];
  if (schema && librarySchema && creatorSchema && userSchema) {
    steps.push(async () => cleanupPhotoFixtureCreators(
      [creatorId, otherCreatorId],
      { sweepAllFixtureUsers: false },
    ));
  }
  if (boss) {
    steps.push(async () => { await boss.stop(); });
    for (const queue of Object.values(QUEUES)) {
      steps.push(async () => { await boss.deleteQueue(queue); });
    }
  }
  steps.push(closeBridge);
  await runCleanupSteps(steps);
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

  it("applies the real-session role matrix to every photo-treatment route", async () => {
    const readableJobId = randomUUID();
    const displayKey = `creators/${creatorId}/press/treatments/${readableJobId}/subject-cutout.png`;
    const uploaded = await storage.upload(displayKey, stream(PNG), {
      contentType: "image/png", contentLength: PNG.byteLength,
    });
    if (!uploaded.ok) throw uploaded.error;
    await db.insert(schema.photoTreatmentJobs).values({
      id: readableJobId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "treat", status: "completed", requestPayload: {}, completedAt: new Date(),
      artifacts: [{
        kind: "subject_cutout", key: displayKey, fileName: "subject-cutout.png", contentType: "image/png",
        sha256: createHash("sha256").update(PNG).digest("hex"), bytes: PNG.byteLength,
      }],
    });
    const base = `/api/creators/${creatorId}/photo-treatments`;
    const reads = [
      ["list palettes", `${base}/palettes`],
      ["read mask state", `${base}/assets/${sourceAssetId}/mask`],
      ["list jobs", `${base}/jobs`],
      ["read job", `${base}/jobs/${readableJobId}`],
      ["read artifact", `${base}/jobs/${readableJobId}/artifacts/0`],
    ] as const;
    for (const [name, path] of reads) {
      for (const [user, status] of [[null, 401], [viewerId, 200], [editorId, 200], [outsiderId, 404], [foreignOwnerId, 404], [adminId, 200]] as const) {
        signInAs(user);
        const response = await app.request(path, { headers: { "x-forwarded-for": randomUUID() } });
        expect(response.status, `${name} as ${user ?? "anonymous"}`).toBe(status);
      }
    }

    const validPalette = { slug: "role-matrix", label: "Role matrix", palette, isDefault: false };
    const prompts = { prompts: { include_boxes: [[0, 0, 1, 1]], exclude_boxes: [], positive_points: [], negative_points: [] } };
    const maskBody = (): FormData => {
      const body = new FormData();
      body.set("file", new File([PNG], "mask.png", { type: "image/png" }));
      return body;
    };
    const mutations: Array<readonly [string, string, string, () => RequestInit]> = [
      ["create palette", "POST", `${base}/palettes`, () => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(validPalette) })],
      ["update palette", "PUT", `${base}/palettes/${randomUUID()}`, () => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(validPalette) })],
      ["delete palette", "DELETE", `${base}/palettes/${randomUUID()}`, () => ({})],
      ["dispatch segment", "POST", `${base}/segment`, () => ({ headers: { "content-type": "application/json" }, body: JSON.stringify({ assetId: sourceAssetId }) })],
      ["dispatch candidates", "POST", `${base}/assets/${sourceAssetId}/candidates`, () => ({ headers: { "content-type": "application/json" }, body: "{}" })],
      ["dispatch prompts", "POST", `${base}/assets/${sourceAssetId}/prompts`, () => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(prompts) })],
      ["upload mask", "PUT", `${base}/assets/${sourceAssetId}/mask`, () => ({ body: maskBody() })],
      ["delete mask", "DELETE", `${base}/assets/${sourceAssetId}/mask`, () => ({})],
      ["dispatch treatment", "POST", `${base}/jobs`, () => ({ headers: { "content-type": "application/json" }, body: JSON.stringify({ assetId: sourceAssetId, recipe: makeRecipe() }) })],
    ];
    for (const [name, method, path, init] of mutations) {
      for (const user of [null, viewerId, outsiderId, foreignOwnerId]) {
        signInAs(user);
        const requestInit = init();
        const response = await app.request(path, {
          ...requestInit,
          method,
          headers: { ...requestInit.headers, "x-forwarded-for": randomUUID() },
        });
        expect(response.status, `${name} as ${user ?? "anonymous"}`).toBe(user === null ? 401 : 403);
      }
    }
  }, 20_000);

  it("runs cold chaining, cache reuse, candidates, prompts, and SVG delivery through real queues and storage", async () => {
    const createdPalette = await services.createCreatorBandPalette(creatorId, {
      slug: "treatment-default", label: "Treatment default", palette, isDefault: true,
    });
    expect(createdPalette.ok).toBe(true);
    const recipe = makeRecipe();
    const actor = { creatorId, isAdmin: false };
    await db.insert(creatorSchema.creatorPressConfigs).values({ creatorId, content: DEFAULT_PRESS_CONTENT });
    const [pressBefore] = await db.select().from(creatorSchema.creatorPressConfigs)
      .where(eq(creatorSchema.creatorPressConfigs.creatorId, creatorId));
    const cold = await services.createPhotoTreatmentJob(boss, actor, ownerId, { assetId: sourceAssetId, recipe });
    expect(cold.ok).toBe(true);
    if (!cold.ok) return;
    const [chainedRow] = await db.select({ chain: schema.photoTreatmentJobs.chainTreatJobId })
      .from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, cold.value.id));
    expect(chainedRow?.chain).toBeNull();
    const [segmentRow] = await db.select().from(schema.photoTreatmentJobs)
      .where(eq(schema.photoTreatmentJobs.chainTreatJobId, cold.value.id));
    expect(segmentRow).toMatchObject({ op: "segment", chainTreatJobId: cold.value.id });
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
    if (!override) throw new Error("Prompted mask override was not persisted");
    expect(await db.select().from(schema.photoSegmentations).where(eq(schema.photoSegmentations.sourceSha256, SOURCE_SHA256)))
      .toHaveLength(1);

    const frameRecipe = makeRecipe({
      recipe_id: "integration-frame", cut_profile: "frame",
      seed_input: { user_seed: 42, source_sha256: SOURCE_SHA256, canonical_variant_key: "integration-frame" },
    });
    const frame = await services.createPhotoTreatmentJob(boss, actor, ownerId, { assetId: sourceAssetId, recipe: frameRecipe });
    expect(frame.ok).toBe(true);
    if (!frame.ok) return;
    expect(frame.value.segmentationId).toBeNull();
    expect(frame.value.maskOverrideId).toBe(override.id);
    await waitForJob(frame.value.id, "completed");
    expect(workerJobs.at(-1)).toMatchObject({ job_id: frame.value.id, op: "treat" });

    const overrideTreatment = await services.createPhotoTreatmentJob(boss, actor, ownerId, { assetId: sourceAssetId, recipe });
    expect(overrideTreatment.ok).toBe(true);
    if (!overrideTreatment.ok) return;
    expect(overrideTreatment.value.maskOverrideId).toBe(override.id);
    expect(overrideTreatment.value.segmentationId).not.toBeNull();
    await waitForJob(overrideTreatment.value.id, "completed");
    expect(workerJobs.at(-1)).toMatchObject({
      job_id: overrideTreatment.value.id, op: "treat", mask_override_rel_path: "mask-override.png",
    });

    const [pressAfter] = await db.select().from(creatorSchema.creatorPressConfigs)
      .where(eq(creatorSchema.creatorPressConfigs.creatorId, creatorId));
    expect(pressAfter).toEqual(pressBefore);

    const svgIndex = completed.artifacts.findIndex((entry) => entry.kind === "cutout_svg");
    signInAs(viewerId);
    const svg = await app.request(`/api/creators/${creatorId}/photo-treatments/jobs/${completed.id}/artifacts/${svgIndex}`);
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-disposition")).toBe("attachment; filename=\"subject-cutout-cutpath.svg\"");
    expect(svg.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(svg.headers.get("x-content-type-options")).toBe("nosniff");
    expect(svg.headers.get("cache-control")).toBe("private, no-store");
    signInAs(foreignOwnerId);
    expect((await app.request(`/api/creators/${creatorId}/photo-treatments/jobs/${completed.id}`)).status).toBe(404);
    expect((await app.request(`/api/creators/${creatorId}/photo-treatments/jobs/${completed.id}/artifacts/${svgIndex}`)).status).toBe(404);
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
      chainTreatJobId: chainedId, op: "segment", status: "running", requestPayload: {},
    }, {
      id: chainedId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "treat", status: "queued", requestPayload: {},
    }]);
    await handlers.handlePhotoDeadLetter([{
      id: randomUUID(), data: { photoJobId: rootId, creatorId, chainTreatJobId: chainedId, busyReschedules: 0 },
    } as Parameters<typeof handlers.handlePhotoDeadLetter>[0][0]]);
    const recovered = await db.select().from(schema.photoTreatmentJobs)
      .where(inArray(schema.photoTreatmentJobs.id, [rootId, chainedId]));
    expect(recovered.every((row) => row.status === "failed" && row.errorCode === "JOB_EXPIRED_OR_EXHAUSTED")).toBe(true);

    const terminalId = randomUUID();
    const terminalDate = new Date("2026-01-01T00:00:00.000Z");
    await db.insert(schema.photoTreatmentJobs).values({
      id: terminalId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "segment", status: "completed", requestPayload: {}, completedAt: terminalDate,
    });
    await handlers.handlePhotoDeadLetter([{
      id: randomUUID(), data: { photoJobId: terminalId, creatorId, busyReschedules: 0 },
    } as Parameters<typeof handlers.handlePhotoDeadLetter>[0][0]]);
    const [terminal] = await db.select().from(schema.photoTreatmentJobs)
      .where(eq(schema.photoTreatmentJobs.id, terminalId));
    expect(terminal).toMatchObject({ status: "completed", errorCode: null, completedAt: terminalDate });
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

  it("counts one cold chain as one admission slot before and after segmentation", async () => {
    const actor = { creatorId, isAdmin: false };
    const segmentId = randomUUID();
    const treatId = randomUUID();
    const helperIds = [randomUUID(), randomUUID()];
    const ids = [segmentId, treatId, ...helperIds];
    try {
      await db.insert(schema.photoTreatmentJobs).values([{
        id: segmentId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
        chainTreatJobId: treatId, op: "segment", status: "running", requestPayload: {},
      }, {
        id: treatId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
        op: "treat", status: "queued", requestPayload: {},
      }, ...helperIds.map((id) => ({
        id, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
        op: "segment" as const, status: "queued" as const, requestPayload: {},
      }))]);
      const duringSegment = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, false);
      expect(duringSegment).toMatchObject({ ok: false, error: { code: "PHOTO_TREATMENT_IN_FLIGHT_LIMIT" } });
      const [duringCount] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.photoTreatmentJobs)
        .where(and(
          eq(schema.photoTreatmentJobs.creatorId, creatorId),
          inArray(schema.photoTreatmentJobs.status, ["queued", "running"]),
          isNull(schema.photoTreatmentJobs.chainTreatJobId),
          inArray(schema.photoTreatmentJobs.id, ids),
        ));
      expect(duringCount?.count).toBe(3);

      await db.update(schema.photoTreatmentJobs).set({ status: "completed", completedAt: new Date() })
        .where(eq(schema.photoTreatmentJobs.id, segmentId));
      await db.update(schema.photoTreatmentJobs).set({ status: "running" })
        .where(eq(schema.photoTreatmentJobs.id, treatId));
      const duringTreat = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, false);
      expect(duringTreat).toMatchObject({ ok: false, error: { code: "PHOTO_TREATMENT_IN_FLIGHT_LIMIT" } });
      const [treatCount] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.photoTreatmentJobs)
        .where(and(
          eq(schema.photoTreatmentJobs.creatorId, creatorId),
          inArray(schema.photoTreatmentJobs.status, ["queued", "running"]),
          isNull(schema.photoTreatmentJobs.chainTreatJobId),
          inArray(schema.photoTreatmentJobs.id, ids),
        ));
      expect(treatCount?.count).toBe(3);
    } finally {
      await db.update(schema.photoTreatmentJobs).set({ status: "failed", completedAt: new Date() })
        .where(inArray(schema.photoTreatmentJobs.id, ids));
    }
  });

  it("reschedules every busy signal without consuming retries and preserves rows on reschedule failure", async () => {
    const { photoWorkerGate, maxBusyReschedules } = await import("../../src/services/photo-treatment-bridge.js");
    const testHandlers = await import("../../src/jobs/handlers/photo-treatment.js");
    const ids: string[] = [];
    try {
      for (const mode of ["local", "health", "http", "framed"] as const) {
        photoWorkerGate.release();
        const id = randomUUID();
        ids.push(id);
        await db.insert(schema.photoTreatmentJobs).values({
          id, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
          op: "segment", status: "queued", requestPayload: { detectCandidates: true },
        });
        const send = vi.fn().mockResolvedValue(`rescheduled-${mode}`);
        const fakeBoss = { send } as unknown as PgBoss;
        if (mode === "local") expect(photoWorkerGate.tryAcquire()).toBe(true);
        if (mode === "health") healthBusy = true;
        if (mode === "http") nextHttpStatus = 409;
        if (mode === "framed") nextFailureCode = "WORKER_MUTEX_BUSY";
        await testHandlers.handlePhotoSegment([{
          id: `original-${mode}`, data: { photoJobId: id, creatorId, busyReschedules: 0 },
        } as Parameters<typeof testHandlers.handlePhotoSegment>[0][0]], fakeBoss);
        expect(send, `busy mode ${mode}`).toHaveBeenCalledWith(QUEUES.segment, {
          photoJobId: id, creatorId, busyReschedules: 1,
        }, expect.objectContaining({ startAfter: 15, retryLimit: 2 }));
        const [row] = await db.select().from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, id));
        expect(row).toMatchObject({
          status: mode === "local" ? "queued" : "running", bossJobId: `rescheduled-${mode}`,
        });
        photoWorkerGate.release();
        healthBusy = false;
      }

      const failedSendId = randomUUID();
      ids.push(failedSendId);
      await db.insert(schema.photoTreatmentJobs).values({
        id: failedSendId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
        op: "segment", status: "queued", requestPayload: { detectCandidates: true },
      });
      healthBusy = true;
      await expect(testHandlers.handlePhotoSegment([{
        id: "failed-reschedule", data: { photoJobId: failedSendId, creatorId, busyReschedules: 0 },
      } as Parameters<typeof testHandlers.handlePhotoSegment>[0][0]], { send: vi.fn().mockResolvedValue(null) } as unknown as PgBoss))
        .rejects.toMatchObject({ code: "ENQUEUE_FAILED" });
      const [unsent] = await db.select().from(schema.photoTreatmentJobs)
        .where(eq(schema.photoTreatmentJobs.id, failedSendId));
      expect(unsent).toMatchObject({ status: "running", bossJobId: null });
      healthBusy = false;

      const cappedId = randomUUID();
      ids.push(cappedId);
      await db.insert(schema.photoTreatmentJobs).values({
        id: cappedId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
        op: "segment", status: "running", requestPayload: { detectCandidates: true },
      });
      expect(photoWorkerGate.tryAcquire()).toBe(true);
      const capSend = vi.fn();
      await testHandlers.handlePhotoSegment([{
        id: "capped-reschedule",
        data: { photoJobId: cappedId, creatorId, busyReschedules: maxBusyReschedules(120) },
      } as Parameters<typeof testHandlers.handlePhotoSegment>[0][0]], { send: capSend } as unknown as PgBoss);
      expect(capSend).not.toHaveBeenCalled();
      const [capped] = await db.select().from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, cappedId));
      expect(capped).toMatchObject({ status: "failed", errorCode: "WORKER_MUTEX_BUSY" });
    } finally {
      healthBusy = false;
      nextHttpStatus = null;
      nextFailureCode = null;
      photoWorkerGate.release();
      if (ids.length) await db.update(schema.photoTreatmentJobs).set({ status: "failed", completedAt: new Date() })
        .where(and(inArray(schema.photoTreatmentJobs.id, ids), inArray(schema.photoTreatmentJobs.status, ["queued", "running"])));
    }
  }, 20_000);

  it("does not let an older prompted completion overwrite a newer human mask", async () => {
    const id = randomUUID();
    const createdAt = new Date(Date.now() - 60_000);
    await db.insert(schema.photoTreatmentJobs).values({
      id, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "segment", status: "queued", createdAt,
      requestPayload: { prompts: { include_boxes: [[0, 0, 1, 1]], exclude_boxes: [], positive_points: [], negative_points: [] } },
    });
    const uploaded = await services.putPhotoMaskOverride({ creatorId, isAdmin: false }, ownerId, sourceAssetId, PNG);
    expect(uploaded.ok).toBe(true);
    await handlers.handlePhotoSegment([{
      id: "stale-prompt", data: { photoJobId: id, creatorId, busyReschedules: 0 },
    } as Parameters<typeof handlers.handlePhotoSegment>[0][0]], { send: vi.fn() } as unknown as PgBoss);
    const [override] = await db.select().from(schema.photoMaskOverrides).where(and(
      eq(schema.photoMaskOverrides.creatorId, creatorId), eq(schema.photoMaskOverrides.assetId, sourceAssetId),
    ));
    expect(override).toMatchObject({ origin: "upload", updatedByUserId: ownerId });
    const [job] = await db.select().from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, id));
    expect(job).toMatchObject({ status: "completed", maskOverrideId: null });
  });

  it("fails invalid worker runtime enums and programming errors permanently without poisoning reads", async () => {
    const actor = { creatorId, isAdmin: false };
    nextRuntimeOverride = { resolved_cut_profile: "not-a-cut-profile" };
    const dispatched = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, false);
    expect(dispatched.ok).toBe(true);
    if (!dispatched.ok) return;
    const failed = await waitForJob(dispatched.value.id, "failed");
    expect(failed.errorCode).toBe("WORKER_PROTOCOL_INVALID");
    signInAs(viewerId);
    expect((await app.request(`/api/creators/${creatorId}/photo-treatments/jobs`)).status).toBe(200);
    expect((await app.request(`/api/creators/${creatorId}/photo-treatments/jobs/${dispatched.value.id}`)).status).toBe(200);

    const invalidId = randomUUID();
    await db.insert(schema.photoTreatmentJobs).values({
      id: invalidId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "treat", status: "queued", requestPayload: { recipe: { invalid: true } },
    });
    await expect(handlers.handlePhotoTreat([{
      id: "programming-error", data: { photoJobId: invalidId, creatorId, busyReschedules: 0 },
    } as Parameters<typeof handlers.handlePhotoTreat>[0][0]], { send: vi.fn() } as unknown as PgBoss))
      .resolves.toBeUndefined();
    const [invalid] = await db.select().from(schema.photoTreatmentJobs).where(eq(schema.photoTreatmentJobs.id, invalidId));
    expect(invalid).toMatchObject({ status: "failed", errorCode: "WORKER_FAILED" });
  }, 15_000);

  it("fails both chained rows when the treatment enqueue cannot be written", async () => {
    const segmentId = randomUUID();
    const treatId = randomUUID();
    await db.insert(schema.photoTreatmentJobs).values([{
      id: segmentId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      chainTreatJobId: treatId, op: "segment", status: "queued",
      requestPayload: { modelProfile: "fast-union", segmentationProvider: "rembg", cutProfile: "stage", canonical: true },
    }, {
      id: treatId, creatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      op: "treat", status: "queued", requestPayload: { recipe: makeRecipe() },
    }]);
    await handlers.handlePhotoSegment([{
      id: "chain-enqueue-failure", data: { photoJobId: segmentId, creatorId, chainTreatJobId: treatId, busyReschedules: 0 },
    } as Parameters<typeof handlers.handlePhotoSegment>[0][0]], { send: vi.fn().mockResolvedValue(null) } as unknown as PgBoss);
    const rows = await db.select().from(schema.photoTreatmentJobs)
      .where(inArray(schema.photoTreatmentJobs.id, [segmentId, treatId]));
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.status === "failed" && row.errorCode === "ENQUEUE_FAILED")).toBe(true);
  });

  it("refuses foreign and deleted sources, foreign references, and invalid resolved recipes", async () => {
    const actor = { creatorId, isAdmin: false };
    const foreign = await services.createPhotoCandidateJob(boss, actor, ownerId, foreignSourceAssetId, false);
    expect(foreign).toMatchObject({ ok: false, error: { code: "NOT_FOUND", statusCode: 404 } });

    await db.update(librarySchema.contentAssets).set({ deletedAt: new Date() })
      .where(eq(librarySchema.contentAssets.id, sourceAssetId));
    try {
      const deleted = await services.createPhotoCandidateJob(boss, actor, ownerId, sourceAssetId, false);
      expect(deleted).toMatchObject({ ok: false, error: { code: "NOT_FOUND", statusCode: 404 } });
    } finally {
      await db.update(librarySchema.contentAssets).set({ deletedAt: null })
        .where(eq(librarySchema.contentAssets.id, sourceAssetId));
    }

    const defaultPalette = await services.createCreatorBandPalette(creatorId, {
      slug: `authorization-${randomUUID()}`, label: "Authorization", palette, isDefault: true,
    });
    expect(defaultPalette.ok).toBe(true);
    const foreignPalette = await services.createCreatorBandPalette(otherCreatorId, {
      slug: `foreign-${randomUUID()}`, label: "Foreign", palette, isDefault: false,
    });
    expect(foreignPalette.ok).toBe(true);
    if (foreignPalette.ok) {
      const wrongPalette = await services.createPhotoTreatmentJob(boss, actor, ownerId, {
        assetId: sourceAssetId, paletteId: foreignPalette.value.id, recipe: makeRecipe(),
      });
      expect(wrongPalette).toMatchObject({ ok: false, error: { code: "NOT_FOUND", statusCode: 404 } });
    }

    const foreignOverrideId = randomUUID();
    await db.insert(schema.photoMaskOverrides).values({
      id: foreignOverrideId, creatorId: otherCreatorId, assetId: sourceAssetId, sourceSha256: SOURCE_SHA256,
      maskKey: `creators/${otherCreatorId}/press/masks/${sourceAssetId}.png`,
      maskSha256: createHash("sha256").update(PNG).digest("hex"), origin: "upload",
    });
    const wrongOverride = await services.createPhotoTreatmentJob(boss, actor, ownerId, {
      assetId: sourceAssetId, recipe: makeRecipe(), maskOverrideId: foreignOverrideId,
    });
    expect(wrongOverride).toMatchObject({ ok: false, error: { code: "NOT_FOUND", statusCode: 404 } });

    const invalidRecipe = makeRecipe({ matte_mode: "silhouette", matte_color: "missing-swatch" });
    const invalid = await services.createPhotoTreatmentJob(boss, actor, ownerId, {
      assetId: sourceAssetId, recipe: invalidRecipe,
    });
    expect(invalid).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR", statusCode: 400 } });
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

  it("persists workingFrame from worker segment declarations, falls back to scaled source blob dimensions, filters jobs by op, and guards mask download", async () => {
    const actor = { creatorId, isAdmin: false };
    // Clear prior completed jobs/overrides from earlier tests in this file so we test the cold fallback cleanly
    await db.delete(schema.photoTreatmentJobs).where(and(
      eq(schema.photoTreatmentJobs.creatorId, creatorId),
      eq(schema.photoTreatmentJobs.assetId, sourceAssetId),
    ));
    await db.delete(schema.photoMaskOverrides).where(and(
      eq(schema.photoMaskOverrides.creatorId, creatorId),
      eq(schema.photoMaskOverrides.assetId, sourceAssetId),
    ));
    // 1. Before any segment job runs, getPhotoMaskState falls back to scaled source blob dimensions (4000x3000 -> 1800x1350)
    await db.update(librarySchema.contentBlobs)
      .set({ width: 4000, height: 3000 })
      .where(eq(librarySchema.contentBlobs.sha256, SOURCE_SHA256));
    try {
      const initialMask = await services.getPhotoMaskState(actor, sourceAssetId);
      expect(initialMask.ok).toBe(true);
      if (initialMask.ok) {
        expect(initialMask.value.workingFrame).toEqual({ width: 1800, height: 1350 });
      }

      // Malformed persisted workingFrame falls back cleanly to source blob dimensions
      const badFrameJobId = randomUUID();
      await db.insert(schema.photoTreatmentJobs).values({
        id: badFrameJobId,
        creatorId,
        assetId: sourceAssetId,
        sourceSha256: SOURCE_SHA256,
        op: "segment",
        status: "completed",
        requestPayload: { workingFrame: { width: -5, height: "invalid" } },
      });
      const afterBadFrame = await services.getPhotoMaskState(actor, sourceAssetId);
      expect(afterBadFrame.ok).toBe(true);
      if (afterBadFrame.ok) {
        expect(afterBadFrame.value.workingFrame).toEqual({ width: 1800, height: 1350 });
      }

      // 2. Real prompted segment job captures worker active_mask dimensions into requestPayload.workingFrame
      nextFrameDimensions = { width: 1200, height: 1800 };
      const prompted = await services.createPhotoPromptJob(boss, actor, ownerId, sourceAssetId, {
        include_boxes: [[10, 20, 400, 600]],
        exclude_boxes: [],
        positive_points: [[200, 300]],
        negative_points: [],
      });
      expect(prompted.ok).toBe(true);
      if (!prompted.ok) return;
      const donePrompt = await waitForJob(prompted.value.id, "completed");
      expect(donePrompt.requestPayload).toMatchObject({ workingFrame: { width: 1200, height: 1800 } });

      const maskAfterPrompt = await services.getPhotoMaskState(actor, sourceAssetId);
      expect(maskAfterPrompt.ok).toBe(true);
      if (maskAfterPrompt.ok) {
        expect(maskAfterPrompt.value.workingFrame).toEqual({ width: 1200, height: 1800 });
        expect(maskAfterPrompt.value.override?.origin).toBe("prompts");
      }

      // 3. Real mask download endpoint streams PNG with hardened headers for authorized member and refuses foreign creator + outsider
      const downloadPath = `/api/creators/${creatorId}/photo-treatments/assets/${sourceAssetId}/mask/download`;
      signInAs(viewerId);
      const allowedDownload = await app.request(downloadPath);
      expect(allowedDownload.status).toBe(200);
      expect(allowedDownload.headers.get("content-type")).toBe("image/png");
      expect(allowedDownload.headers.get("x-content-type-options")).toBe("nosniff");
      expect(allowedDownload.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
      expect(allowedDownload.headers.get("cache-control")).toBe("private, no-store");
      expect(new Uint8Array(await allowedDownload.arrayBuffer())).toEqual(PNG);

      signInAs(foreignOwnerId);
      expect((await app.request(downloadPath)).status).toBe(404);
      signInAs(outsiderId);
      expect((await app.request(downloadPath)).status).toBe(404);

      // 4. listPhotoTreatmentJobs filters by op ("segment" vs "treat") against PostgreSQL
      const defaultPalette = await services.createCreatorBandPalette(creatorId, {
        slug: `op-filter-${randomUUID()}`, label: "Op filter", palette, isDefault: true,
      });
      expect(defaultPalette.ok).toBe(true);
      const treatJob = await services.createPhotoTreatmentJob(boss, actor, ownerId, {
        assetId: sourceAssetId,
        recipe: makeRecipe({ palette_ref: defaultPalette.ok ? defaultPalette.value.slug : "op-filter" }),
      });
      expect(treatJob.ok).toBe(true);
      if (!treatJob.ok) return;
      await waitForJob(treatJob.value.id, "completed");

      const onlyTreat = await services.listPhotoTreatmentJobs(creatorId, { limit: 50, offset: 0, op: "treat" });
      expect(onlyTreat.ok).toBe(true);
      if (onlyTreat.ok) {
        expect(onlyTreat.value.length).toBeGreaterThanOrEqual(1);
        expect(onlyTreat.value.every((row) => row.op === "treat")).toBe(true);
        expect(onlyTreat.value.some((row) => row.id === treatJob.value.id)).toBe(true);
      }

      const onlySegment = await services.listPhotoTreatmentJobs(creatorId, { limit: 50, offset: 0, op: "segment" });
      expect(onlySegment.ok).toBe(true);
      if (onlySegment.ok) {
        expect(onlySegment.value.length).toBeGreaterThanOrEqual(1);
        expect(onlySegment.value.every((row) => row.op === "segment")).toBe(true);
        expect(onlySegment.value.some((row) => row.id === prompted.value.id)).toBe(true);
      }
    } finally {
      nextFrameDimensions = null;
      await db.update(librarySchema.contentBlobs)
        .set({ width: 1, height: 1 })
        .where(eq(librarySchema.contentBlobs.sha256, SOURCE_SHA256));
    }
  }, 20_000);
});
