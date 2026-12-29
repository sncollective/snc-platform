import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:net";

import { PutObjectCommand } from "@aws-sdk/client-s3";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import type { Context } from "hono";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const previousEnv = {
  CLAMAV_HOST: process.env.CLAMAV_HOST,
  CLAMAV_PORT: process.env.CLAMAV_PORT,
  CLAMAV_TIMEOUT_MS: process.env.CLAMAV_TIMEOUT_MS,
  MEDIA_ORIGIN_URL: process.env.MEDIA_ORIGIN_URL,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
};

const clamConnections = new Set<import("node:net").Socket>();
const clamServer = createServer((socket) => {
  clamConnections.add(socket);
  socket.on("close", () => clamConnections.delete(socket));
  let received = Buffer.alloc(0);
  let commandRead = false;
  let expectedBytes: number | null = null;
  let scanned = Buffer.alloc(0);

  const reply = (): void => {
    const infected = scanned.includes(Buffer.from("EICAR-STANDARD-ANTIVIRUS-TEST-FILE"));
    socket.end(infected
      ? "stream: Eicar-Test-Signature FOUND\0"
      : "stream: OK\0");
  };

  socket.on("data", (chunk) => {
    received = Buffer.concat([received, chunk]);
    if (!commandRead && received.length >= 10) {
      expect(received.subarray(0, 10).toString("ascii")).toBe("zINSTREAM\0");
      received = received.subarray(10);
      commandRead = true;
    }
    if (!commandRead) return;

    while (expectedBytes !== 0) {
      if (expectedBytes === null) {
        if (received.length < 4) return;
        expectedBytes = received.readUInt32BE(0);
        received = received.subarray(4);
      }
      if (expectedBytes === 0) break;
      if (received.length < expectedBytes) return;
      scanned = Buffer.concat([scanned, received.subarray(0, expectedBytes)]);
      received = received.subarray(expectedBytes);
      expectedBytes = null;
    }
    reply();
  });
});
await new Promise<void>((resolve) => clamServer.listen(0, "127.0.0.1", resolve));
const clamAddress = clamServer.address();
if (!clamAddress || typeof clamAddress === "string") throw new Error("Missing mock clamd address");

process.env.CLAMAV_HOST = "127.0.0.1";
process.env.CLAMAV_PORT = String(clamAddress.port);
process.env.CLAMAV_TIMEOUT_MS = "2000";
// This is deliberately the live Garage S3 endpoint, not the application origin.
process.env.MEDIA_ORIGIN_URL = "http://localhost:3900";
process.env.BETTER_AUTH_URL = "http://localhost:3080";

const { auth } = await import("../../src/auth/auth.js");
const { config } = await import("../../src/config.js");
const { db } = await import("../../src/db/connection.js");
const { content } = await import("../../src/db/schema/content.schema.js");
const { creatorMembers, creatorProfiles } = await import("../../src/db/schema/creator.schema.js");
const { processingJobs } = await import("../../src/db/schema/processing.schema.js");
const { contentBlobs } = await import("../../src/db/schema/library.schema.js");
const { users } = await import("../../src/db/schema/user.schema.js");
const { errorHandler } = await import("../../src/middleware/error-handler.js");
const { contentMediaRoutes } = await import("../../src/routes/content-media.routes.js");
const { handleProbeCodec } = await import("../../src/jobs/handlers/probe-codec.js");
const { deriveLibraryKey, uploadLibraryAsset } = await import("../../src/services/library.js");
const { completeUploadFlow } = await import("../../src/services/upload-completion.js");
const { createMediaOriginSigner, s3Bucket, s3Client, storage } = await import("../../src/storage/index.js");

const ownerUserId = randomUUID();
const strangerUserId = randomUUID();
const creatorId = randomUUID();
const publicVideoId = randomUUID();
const subscriberVideoId = randomUUID();
const probeVideoId = randomUUID();
const allContentIds = [publicVideoId, subscriberVideoId, probeVideoId];
const touchedKeys = new Set<string>();
const touchedBlobHashes = new Set<string>();

const logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};
type RequestLoggerEnv = { Variables: { logger: typeof logger } };

const app = new Hono();
app.use("*", async (c: Context<RequestLoggerEnv>, next) => {
  c.set("logger", logger);
  await next();
});
app.onError(errorHandler);
app.route("/api/content", contentMediaRoutes);

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Upload hardening user",
      email: `upload-hardening-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(),
      userId,
      token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000),
      createdAt: now,
      updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
};

const signOut = (): void => {
  vi.spyOn(auth.api, "getSession").mockResolvedValue(
    null as unknown as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
};

const putObject = async (
  key: string,
  body: string | Uint8Array,
  contentType: string,
  contentDisposition?: string,
): Promise<void> => {
  if (!s3Client || !s3Bucket) throw new Error("Upload hardening integration requires Garage S3");
  await s3Client.send(new PutObjectCommand({
    Bucket: s3Bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    ...(contentDisposition ? { ContentDisposition: contentDisposition } : {}),
  }));
  touchedKeys.add(key);
};

const pngBytes = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
));
const eicarSuffix = new TextEncoder().encode("\nEICAR-STANDARD-ANTIVIRUS-TEST-FILE");

beforeAll(async () => {
  if (!s3Client || !s3Bucket) throw new Error("Upload hardening integration requires STORAGE_TYPE=s3");
  const now = new Date();
  await db.insert(users).values([ownerUserId, strangerUserId].map((id) => ({
    id,
    name: "Upload hardening user",
    email: `upload-hardening-${id}@example.test`,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  })));
  await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Upload hardening creator" });
  await db.insert(creatorMembers).values({ creatorId, userId: ownerUserId, role: "owner" });
  await db.insert(content).values([
    {
      id: publicVideoId,
      creatorId,
      type: "video",
      title: "Public upload hardening video",
      publishedAt: now,
    },
    {
      id: subscriberVideoId,
      creatorId,
      type: "video",
      title: "Subscriber upload hardening video",
      mediaKey: `content/${subscriberVideoId}/media/video.mp4`,
      captionsKey: `content/${subscriberVideoId}/captions/captions.vtt`,
      visibility: "subscribers",
      publishedAt: now,
    },
    {
      id: probeVideoId,
      creatorId,
      type: "video",
      title: "Infected probe video",
      mediaKey: `content/${probeVideoId}/media/infected.mp4`,
      processingStatus: "processing",
      publishedAt: null,
    },
  ]);
});

afterAll(async () => {
  for (const key of touchedKeys) await storage.delete(key);
  await db.delete(content).where(inArray(content.id, allContentIds));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, creatorId));
  await db.delete(users).where(inArray(users.id, [ownerUserId, strangerUserId]));
  if (touchedBlobHashes.size > 0) {
    await db.delete(contentBlobs).where(inArray(contentBlobs.sha256, [...touchedBlobHashes]));
  }
  vi.restoreAllMocks();
  for (const socket of clamConnections) socket.destroy();
  await new Promise<void>((resolve) => clamServer.close(() => resolve()));
  for (const [name, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("upload malware scanning with live PostgreSQL and Garage", () => {
  it("stores clean library images and rejects infected bytes without storage residue", async () => {
    const clean = await uploadLibraryAsset(creatorId, {
      name: "clean.png",
      declaredType: "image/png",
      size: pngBytes.byteLength,
      bytes: pngBytes,
    });
    expect(clean.ok).toBe(true);
    if (clean.ok) {
      touchedKeys.add(clean.value.asset.storageKey);
      touchedBlobHashes.add(clean.value.asset.blobSha256);
      expect((await storage.head(clean.value.asset.storageKey)).ok).toBe(true);
    }

    const infectedBytes = Uint8Array.from([...pngBytes, ...eicarSuffix]);
    const infectedHash = createHash("sha256").update(infectedBytes).digest("hex");
    const infectedKey = deriveLibraryKey(infectedHash, "png");
    touchedKeys.add(infectedKey);
    await storage.delete(infectedKey);
    const infected = await uploadLibraryAsset(creatorId, {
      name: "infected.png",
      declaredType: "image/png",
      size: infectedBytes.byteLength,
      bytes: infectedBytes,
    });

    expect(infected.ok).toBe(false);
    if (!infected.ok) expect(infected.error.statusCode).toBe(400);
    expect((await storage.head(infectedKey)).ok).toBe(false);
  });

  it("rejects infected direct captions before upload, then stores clean captions", async () => {
    signInAs(ownerUserId);
    const key = `content/${publicVideoId}/captions/captions.vtt`;
    touchedKeys.add(key);
    const infectedForm = new FormData();
    infectedForm.append("file", new File([
      `WEBVTT\n${new TextDecoder().decode(eicarSuffix)}`,
    ], "captions.vtt", { type: "text/vtt" }));

    const infected = await app.request(`/api/content/${publicVideoId}/upload?field=captions`, {
      method: "POST",
      body: infectedForm,
    });
    expect(infected.status).toBe(400);
    expect((await storage.head(key)).ok).toBe(false);

    const cleanForm = new FormData();
    cleanForm.append("file", new File(["WEBVTT\n"], "captions.vtt", { type: "text/vtt" }));
    const clean = await app.request(`/api/content/${publicVideoId}/upload?field=captions`, {
      method: "POST",
      body: cleanForm,
    });
    expect(clean.status).toBe(200);
    expect((await storage.head(key)).ok).toBe(true);
  });

  it("moves clean completion captions to a verified server key and deletes infected temporary keys", async () => {
    const temporaryKey = `content/${publicVideoId}/captions/temporary-${randomUUID()}.vtt`;
    await putObject(temporaryKey, "WEBVTT\n", "text/vtt");
    const completed = await completeUploadFlow({
      body: { key: temporaryKey, purpose: "content-captions", resourceId: publicVideoId },
      userId: ownerUserId,
      roles: [],
      storage,
      logger,
    });

    expect(completed.key).toMatch(/^content\/.+\/captions\/verified-[0-9a-f-]+\.vtt$/);
    expect(completed.key).not.toBe(temporaryKey);
    touchedKeys.add(completed.key);
    expect((await storage.head(completed.key)).ok).toBe(true);
    expect((await storage.head(temporaryKey)).ok).toBe(false);

    const infectedKey = `content/${publicVideoId}/captions/infected-${randomUUID()}.vtt`;
    await putObject(infectedKey, `WEBVTT\n${new TextDecoder().decode(eicarSuffix)}`, "text/vtt");
    await expect(completeUploadFlow({
      body: { key: infectedKey, purpose: "content-captions", resourceId: publicVideoId },
      userId: ownerUserId,
      roles: [],
      storage,
      logger,
    })).rejects.toMatchObject({ statusCode: 400 });
    expect((await storage.head(infectedKey)).ok).toBe(false);
  });

  it("deletes infected probe media and marks its real content row and processing job failed", async () => {
    const key = `content/${probeVideoId}/media/infected.mp4`;
    await putObject(key, eicarSuffix, "video/mp4");

    await handleProbeCodec([{
      id: randomUUID(),
      name: "media/probe-codec",
      data: { contentId: probeVideoId },
    }] as never, { send: vi.fn() } as never);

    expect((await storage.head(key)).ok).toBe(false);
    const [row] = await db.select().from(content).where(eq(content.id, probeVideoId));
    expect(row).toMatchObject({ mediaKey: null, processingStatus: "failed" });
    const jobs = await db.select().from(processingJobs).where(eq(processingJobs.contentId, probeVideoId));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ status: "failed", error: "Malware detected" });
  });
});

describe("isolated media origin with live Garage", () => {
  it("fetches real presigned VTT and MP4 GET URLs with the expected MIME and disposition", async () => {
    const signer = createMediaOriginSigner(config);
    expect(signer).not.toBeNull();
    if (!signer) return;

    const fixtures = [
      {
        key: `integration/upload-hardening/${randomUUID()}.vtt`,
        body: "WEBVTT\n",
        contentType: "text/vtt; charset=utf-8",
        filename: "captions.vtt",
      },
      {
        key: `integration/upload-hardening/${randomUUID()}.mp4`,
        body: new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]),
        contentType: "video/mp4",
        filename: "video.mp4",
      },
    ] as const;

    for (const fixture of fixtures) {
      const disposition = `inline; filename="${fixture.filename}"`;
      // Stored metadata matches the override as well, so the assertions remain
      // truthful on Garage versions that ignore response-* query overrides.
      await putObject(fixture.key, fixture.body, fixture.contentType, disposition);
      const signed = await signer.signGetUrl(fixture.key, {
        expiresInSeconds: 60,
        responseContentType: fixture.contentType,
        responseContentDisposition: disposition,
      });
      expect(signed.ok).toBe(true);
      if (!signed.ok) continue;
      const url = new URL(signed.value);
      expect(url.origin).toBe("http://localhost:3900");
      expect(url.searchParams.has("X-Amz-Signature")).toBe(true);
      expect(url.searchParams.get("response-content-type")).toBe(fixture.contentType);
      expect(url.searchParams.get("response-content-disposition")).toBe(disposition);

      const response = await fetch(signed.value);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe(fixture.contentType);
      expect(response.headers.get("Content-Disposition")).toBe(disposition);
      await response.arrayBuffer();
    }
  });

  it("enforces subscriber 401/403 before signing media and captions, then returns no-store 302s", async () => {
    const mediaKey = `content/${subscriberVideoId}/media/video.mp4`;
    const captionsKey = `content/${subscriberVideoId}/captions/captions.vtt`;
    await putObject(mediaKey, new Uint8Array([1, 2, 3]), "video/mp4");
    await putObject(captionsKey, "WEBVTT\n", "text/vtt; charset=utf-8");

    for (const path of ["media", "captions"] as const) {
      signOut();
      expect((await app.request(`/api/content/${subscriberVideoId}/${path}`)).status).toBe(401);
      signInAs(strangerUserId);
      expect((await app.request(`/api/content/${subscriberVideoId}/${path}`)).status).toBe(403);

      signInAs(ownerUserId);
      const response = await app.request(`/api/content/${subscriberVideoId}/${path}`);
      expect(response.status).toBe(302);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("Vary")).toBe("Cookie");
      const location = new URL(response.headers.get("Location")!);
      expect(location.origin).toBe("http://localhost:3900");
      expect(location.searchParams.has("X-Amz-Signature")).toBe(true);
      expect(location.searchParams.get("response-content-type")).toBe(
        path === "captions" ? "text/vtt; charset=utf-8" : "video/mp4",
      );
    }
  });
});
