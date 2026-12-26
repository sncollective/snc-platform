import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";

import { MAX_FILE_SIZES } from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { content } from "../../src/db/schema/content.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { tusdHookRoutes } from "../../src/routes/tusd-hooks.routes.js";
import { s3Bucket, s3Client, storage } from "../../src/storage/index.js";

// The tusd post-finish hook against real PostgreSQL and real object storage:
// a refused hook must leave every object and the content row exactly as they
// were, and an authorized one must still land the upload at its canonical key.
// Only the Better Auth session lookup is replaced, to choose who is calling.

const ownerUserId = randomUUID();
const intruderUserId = randomUUID();
const creatorId = randomUUID();
const contentId = randomUUID();

const canonicalKey = `content/${contentId}/media/video.mp4`;
const touchedKeys = new Set<string>([canonicalKey]);

const ORIGINAL = "original media owned by the creator";

const put = async (
  key: string,
  text: string,
  contentType = "video/mp4",
): Promise<void> => {
  touchedKeys.add(key);
  const body = new Blob([text]);
  const result = await storage.upload(key, body.stream(), {
    contentType,
    contentLength: body.size,
  });
  if (!result.ok) throw result.error;
};

/** Object body as text, or null when the object does not exist. */
const read = async (key: string): Promise<string | null> => {
  const result = await storage.download(key);
  if (!result.ok) return null;
  return new Response(result.value.stream).text();
};

/** A fresh tusd-shaped object key holding `text`, as tusd leaves it after an upload. */
const stageTusUpload = async (
  text: string,
  contentType = "video/mp4",
): Promise<string> => {
  const key = `tus/${randomUUID().replaceAll("-", "")}`;
  await put(key, text, contentType);
  await put(`${key}.info`, JSON.stringify({ Size: text.length }));
  return key;
};

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Hook test user",
      email: `tusd-hook-${userId}@example.test`,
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
app.onError(errorHandler);
app.route("/api/tusd", tusdHookRoutes);

const postFinish = (storageKey: string): Response | Promise<Response> => {
  const secret = config.TUSD_HOOK_SECRET;
  const url = secret
    ? `/api/tusd/hooks?secret=${encodeURIComponent(secret)}`
    : "/api/tusd/hooks";
  return app.request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      Type: "post-finish",
      Event: {
        Upload: {
          ID: `${storageKey.slice("tus/".length)}+multipart`,
          Size: 64,
          SizeIsDeferred: false,
          Offset: 64,
          MetaData: { purpose: "content-media", resourceId: contentId, filename: "video.mp4" },
          IsPartial: false,
          IsFinal: false,
          PartialUploads: null,
          Storage: { Type: "s3store", Bucket: s3Bucket, Key: storageKey },
        },
        HTTPRequest: {
          Method: "PATCH",
          URI: "/uploads/hook-test",
          RemoteAddr: "127.0.0.1:1",
          Header: { Cookie: ["session=hook-test"] },
        },
      },
    }),
  });
};

const preCreate = (size: number): Response | Promise<Response> => {
  const secret = config.TUSD_HOOK_SECRET;
  const url = secret
    ? `/api/tusd/hooks?secret=${encodeURIComponent(secret)}`
    : "/api/tusd/hooks";
  return app.request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      Type: "pre-create",
      Event: {
        Upload: {
          ID: "hook-precreate-test",
          Size: size,
          SizeIsDeferred: false,
          Offset: 0,
          MetaData: {
            purpose: "content-media",
            resourceId: contentId,
            filename: "video.mp4",
            filetype: "video/mp4",
          },
          IsPartial: false,
          IsFinal: false,
          PartialUploads: null,
          Storage: { Type: "s3store", Bucket: s3Bucket, Key: "" },
        },
        HTTPRequest: {
          Method: "POST",
          URI: "/uploads/",
          RemoteAddr: "127.0.0.1:1",
          Header: { Cookie: ["session=hook-test"] },
        },
      },
    }),
  });
};

const mediaKeyInDatabase = async (): Promise<string | null> => {
  const [row] = await db
    .select({ mediaKey: content.mediaKey })
    .from(content)
    .where(eq(content.id, contentId));
  return row?.mediaKey ?? null;
};

beforeAll(async () => {
  if (!s3Client || !s3Bucket) {
    throw new Error(
      "The tusd hook renames objects through S3; run the integration suite with STORAGE_TYPE=s3.",
    );
  }

  const now = new Date();
  await db.insert(users).values(
    [ownerUserId, intruderUserId].map((id) => ({
      id,
      name: "Hook test user",
      email: `tusd-hook-${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Hook test creator" });
  await db.insert(creatorMembers).values({ creatorId, userId: ownerUserId, role: "owner" });
  await db.insert(content).values({
    id: contentId,
    creatorId,
    type: "video",
    title: "Hook test video",
    mediaKey: canonicalKey,
  });
});

beforeEach(async () => {
  await put(canonicalKey, ORIGINAL);
  await db
    .update(content)
    .set({ mediaKey: canonicalKey, processingStatus: null })
    .where(eq(content.id, contentId));
});

afterAll(async () => {
  for (const key of touchedKeys) {
    await storage.delete(key);
    await storage.delete(`${key}.info`);
  }
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, creatorId));
  await db.delete(users).where(inArray(users.id, [ownerUserId, intruderUserId]));
});

describe("tusd hooks against real authorization and storage", () => {
  it("rejects a non-member before tusd creates an upload", async () => {
    signInAs(intruderUserId);

    const res = await preCreate(64);
    const body = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

    expect(res.status).toBe(200);
    expect(body.RejectUpload).toBe(true);
    expect(body.HTTPResponse?.StatusCode).toBe(403);
  });

  it("rejects declared content-media sizes above the video limit before creation", async () => {
    signInAs(ownerUserId);

    const res = await preCreate(MAX_FILE_SIZES.video + 1);
    const body = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

    expect(res.status).toBe(200);
    expect(body.RejectUpload).toBe(true);
    expect(body.HTTPResponse?.StatusCode).toBe(400);
  });

  it("deletes a non-member's rejected tus object without overwriting creator media", async () => {
    const tusKey = await stageTusUpload("intruder upload");
    signInAs(intruderUserId);

    const res = await postFinish(tusKey);

    expect(await read(canonicalKey)).toBe(ORIGINAL);
    expect(await read(tusKey)).toBeNull();
    expect(await read(`${tusKey}.info`)).toBeNull();
    expect(await mediaKeyInDatabase()).toBe(canonicalKey);
    expect(res.status).toBe(200);
  });

  it("rejects an owner's invalid stored object before replacing canonical media", async () => {
    const tusKey = await stageTusUpload("not a video", "audio/mpeg");
    signInAs(ownerUserId);

    const res = await postFinish(tusKey);

    expect(res.status).toBe(200);
    expect(await read(canonicalKey)).toBe(ORIGINAL);
    expect(await mediaKeyInDatabase()).toBe(canonicalKey);
    expect(await read(tusKey)).toBeNull();
    expect(await read(`${tusKey}.info`)).toBeNull();
  });

  it("does not delete or copy an object outside the tus prefix, even for the owner", async () => {
    signInAs(ownerUserId);

    const res = await postFinish(canonicalKey);

    expect(await read(canonicalKey)).toBe(ORIGINAL);
    expect(await mediaKeyInDatabase()).toBe(canonicalKey);
    expect(res.status).toBe(200);
  });

  it("lands a member's upload at the canonical key and removes the tus source", async () => {
    const tusKey = await stageTusUpload("replacement from the owner");
    signInAs(ownerUserId);

    const res = await postFinish(tusKey);

    expect(res.status).toBe(200);
    expect(await read(canonicalKey)).toBe("replacement from the owner");
    expect(await read(tusKey)).toBeNull();
    expect(await read(`${tusKey}.info`)).toBeNull();
    expect(await mediaKeyInDatabase()).toBe(canonicalKey);
  });
});
