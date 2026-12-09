import { beforeEach, describe, expect, it } from "vitest";

import { NotFoundError } from "@snc/shared";

import {
  createMultipartUploadOwnershipStore,
  type MultipartUploadOwnershipStore,
} from "../../src/services/multipart-upload-ownership.js";

const binding = (uploadId: string) => ({
  uploadId,
  userId: `user-${uploadId}`,
  key: `content/${uploadId}/media/video.mp4`,
});

const expectSessionNotFound = (assertion: () => void): void => {
  expect(assertion).toThrow(NotFoundError);
  expect(assertion).toThrow("Multipart upload session not found");
};

describe("multipart upload ownership store", () => {
  let now: number;
  let store: MultipartUploadOwnershipStore;

  beforeEach(() => {
    now = 1_000;
    store = createMultipartUploadOwnershipStore({
      ttlMs: 100,
      maxEntries: 2,
      now: () => now,
    });
  });

  it("accepts the exact initiating user and key", () => {
    const session = binding("upload-1");
    store.register(session);

    expect(() =>
      store.assertOwned(session.uploadId, session.userId, session.key)
    ).not.toThrow();
  });

  it("uses the same non-leaking refusal for a wrong user or key", () => {
    const session = binding("upload-1");
    store.register(session);

    expectSessionNotFound(() =>
      store.assertOwned(session.uploadId, "user-other", session.key)
    );
    expectSessionNotFound(() =>
      store.assertOwned(session.uploadId, session.userId, "content/other/media/video.mp4")
    );
  });

  it("refuses and removes an entry at its exact expiry", () => {
    const session = binding("upload-1");
    store.register(session);
    now += 100;

    expectSessionNotFound(() =>
      store.assertOwned(session.uploadId, session.userId, session.key)
    );

    // Back inside the original window: a lingering but expired entry would be
    // accepted again, so this proves the refusal deleted it.
    now -= 100;
    expectSessionNotFound(() =>
      store.assertOwned(session.uploadId, session.userId, session.key)
    );
  });

  it("does not extend the fixed expiry after successful assertions", () => {
    const session = binding("upload-1");
    store.register(session);

    now += 50;
    store.assertOwned(session.uploadId, session.userId, session.key);
    now += 25;
    store.assertOwned(session.uploadId, session.userId, session.key);
    now += 25;

    expectSessionNotFound(() =>
      store.assertOwned(session.uploadId, session.userId, session.key)
    );
  });

  it("evicts the oldest live entry at capacity", () => {
    const first = binding("upload-1");
    const second = binding("upload-2");
    const third = binding("upload-3");
    store.register(first);
    store.register(second);
    store.register(third);

    expectSessionNotFound(() =>
      store.assertOwned(first.uploadId, first.userId, first.key)
    );
    expect(() =>
      store.assertOwned(second.uploadId, second.userId, second.key)
    ).not.toThrow();
    expect(() =>
      store.assertOwned(third.uploadId, third.userId, third.key)
    ).not.toThrow();
  });

  it("prunes expired entries before evicting live entries at capacity", () => {
    const expired = binding("upload-1");
    const live = binding("upload-2");
    const added = binding("upload-3");
    store.register(expired);
    now += 1;
    store.register(live);
    now += 99;
    store.register(added);

    expectSessionNotFound(() =>
      store.assertOwned(expired.uploadId, expired.userId, expired.key)
    );
    expect(() =>
      store.assertOwned(live.uploadId, live.userId, live.key)
    ).not.toThrow();
    expect(() =>
      store.assertOwned(added.uploadId, added.userId, added.key)
    ).not.toThrow();

    // Back inside `expired`'s original window: it stays refused only if pruning
    // deleted it, rather than leaving it to be evicted or linger.
    now -= 50;
    expectSessionNotFound(() =>
      store.assertOwned(expired.uploadId, expired.userId, expired.key)
    );
  });

  it("removes a binding idempotently", () => {
    const session = binding("upload-1");
    store.register(session);

    store.remove(session.uploadId);
    store.remove(session.uploadId);

    expectSessionNotFound(() =>
      store.assertOwned(session.uploadId, session.userId, session.key)
    );
  });

  it("clears every binding", () => {
    const first = binding("upload-1");
    const second = binding("upload-2");
    store.register(first);
    store.register(second);

    store.clear();

    expectSessionNotFound(() =>
      store.assertOwned(first.uploadId, first.userId, first.key)
    );
    expectSessionNotFound(() =>
      store.assertOwned(second.uploadId, second.userId, second.key)
    );
  });
});
