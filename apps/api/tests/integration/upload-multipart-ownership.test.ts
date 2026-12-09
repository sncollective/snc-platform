import { randomUUID } from "node:crypto";

import {
  AbortMultipartUploadCommand,
  ListMultipartUploadsCommand,
} from "@aws-sdk/client-s3";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import type { Context } from "hono";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { content } from "../../src/db/schema/content.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { uploadRoutes } from "../../src/routes/upload.routes.js";
import { multipartUploadOwnership } from "../../src/services/multipart-upload-ownership.js";
import { s3Bucket, s3Client } from "../../src/storage/index.js";

// The multipart ownership boundary against real PostgreSQL and Garage: a refused
// follow-up must leave the real multipart upload untouched. Only the Better Auth
// session lookup is replaced, to choose who is calling.

const ownerUserId = randomUUID();
const nonMemberUserId = randomUUID();
const creatorId = randomUUID();
const contentId = randomUUID();

const mockRequestLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

type RequestLoggerEnv = { Variables: { logger: typeof mockRequestLogger } };

interface MultipartSession {
  readonly uploadId: string;
  readonly key: string;
}

let activeUpload: MultipartSession | null = null;

const s3Config = () => {
  if (!s3Client || !s3Bucket) {
    throw new Error(
      "Multipart ownership requires S3; run the integration suite with STORAGE_TYPE=s3.",
    );
  }
  return { client: s3Client, bucket: s3Bucket };
};

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Multipart ownership test user",
      email: `multipart-${userId}@example.test`,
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

const app = new Hono();
app.use("*", async (c: Context<RequestLoggerEnv>, next) => {
  c.set("logger", mockRequestLogger);
  await next();
});
app.onError(errorHandler);
app.route("/api/uploads", uploadRoutes);

/** Whether Garage still reports this multipart upload as in progress. */
const garageHasUpload = async (session: MultipartSession): Promise<boolean> => {
  const { client, bucket } = s3Config();
  const response = await client.send(
    new ListMultipartUploadsCommand({ Bucket: bucket, Prefix: session.key }),
  );
  return (response.Uploads ?? []).some(
    (upload) => upload.UploadId === session.uploadId && upload.Key === session.key,
  );
};

/** The four follow-up endpoints, each presenting the session's valid ID and key. */
const followUpsFor = (session: MultipartSession) => {
  const key = encodeURIComponent(session.key);
  return [
    () => app.request(`/api/uploads/s3/multipart/${session.uploadId}/1?key=${key}`),
    () => app.request(`/api/uploads/s3/multipart/${session.uploadId}?key=${key}`),
    () =>
      app.request(`/api/uploads/s3/multipart/${session.uploadId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: session.key,
          parts: [{ PartNumber: 1, ETag: '"part-1"' }],
        }),
      }),
    () =>
      app.request(`/api/uploads/s3/multipart/${session.uploadId}?key=${key}`, {
        method: "DELETE",
      }),
  ] as const;
};

const expectSessionNotFound = async (res: Response): Promise<void> => {
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({
    error: {
      code: "NOT_FOUND",
      message: "Multipart upload session not found",
    },
  });
};

beforeAll(async () => {
  s3Config();
  multipartUploadOwnership.clear();

  const now = new Date();
  await db.insert(users).values(
    [ownerUserId, nonMemberUserId].map((id) => ({
      id,
      name: "Multipart ownership test user",
      email: `multipart-${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(creatorProfiles).values({
    id: creatorId,
    displayName: "Multipart ownership test creator",
  });
  await db.insert(creatorMembers).values({
    creatorId,
    userId: ownerUserId,
    role: "owner",
  });
  await db.insert(content).values({
    id: contentId,
    creatorId,
    type: "video",
    title: "Multipart ownership test video",
  });
});

afterAll(async () => {
  if (activeUpload && (await garageHasUpload(activeUpload))) {
    const { client, bucket } = s3Config();
    await client.send(
      new AbortMultipartUploadCommand({
        Bucket: bucket,
        Key: activeUpload.key,
        UploadId: activeUpload.uploadId,
      }),
    );
  }
  multipartUploadOwnership.clear();

  await db.delete(content).where(eq(content.id, contentId));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, creatorId));
  await db.delete(users).where(inArray(users.id, [ownerUserId, nonMemberUserId]));
});

describe("S3 multipart ownership against real storage", () => {
  it("leaves an owner's multipart upload untouched when a non-member presents its ID and key", async () => {
    // The owner initiates a real multipart upload and may follow up on it.
    signInAs(ownerUserId);
    const created = await app.request("/api/uploads/s3/multipart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose: "content-media",
        resourceId: contentId,
        filename: "video.mp4",
        contentType: "video/mp4",
        size: 100 * 1024 * 1024,
      }),
    });
    expect(created.status).toBe(200);
    const session = (await created.json()) as MultipartSession;
    activeUpload = session;

    const [signPart, listParts, complete, abort] = followUpsFor(session);
    expect((await signPart()).status).toBe(200);
    expect((await listParts()).status).toBe(200);
    expect(await garageHasUpload(session)).toBe(true);

    // A non-member holding the valid ID and key is refused by every follow-up
    // endpoint with the same non-leaking 404.
    signInAs(nonMemberUserId);
    for (const followUp of [signPart, listParts, complete, abort]) {
      await expectSessionNotFound(await followUp());
    }
    expect(await garageHasUpload(session)).toBe(true);

    // The refused requests neither completed nor aborted the real upload.
    signInAs(ownerUserId);
    expect((await listParts()).status).toBe(200);

    // A successful abort consumes the ownership binding and the Garage upload.
    expect((await abort()).status).toBe(200);
    await expectSessionNotFound(await listParts());
    expect(await garageHasUpload(session)).toBe(false);
    activeUpload = null;
  });
});
