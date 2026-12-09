import { NotFoundError } from "@snc/shared";

// ── Public Types ──

/** The capability a follow-up multipart request must present exactly as registered. */
export interface MultipartUploadBinding {
  readonly uploadId: string;
  readonly userId: string;
  readonly key: string;
}

/** Ownership bindings for initiated S3 multipart uploads. */
export interface MultipartUploadOwnershipStore {
  /**
   * Bind an S3-issued `uploadId` to the initiating user and the server-generated key.
   * The binding expires `ttlMs` later and is never extended by activity. Registration
   * prunes expired entries first; when the store is still at `maxEntries`, it evicts the
   * oldest-inserted live entries until the new entry fits. An evicted session afterwards
   * behaves exactly like an unknown one.
   */
  register(binding: MultipartUploadBinding): void;
  /**
   * Require a live binding whose user and key both match exactly.
   *
   * @throws {NotFoundError} For an unknown, expired, evicted, cross-user, or
   * mismatched-key session — the same non-leaking refusal in every case. An expired
   * entry is deleted when it is refused.
   */
  assertOwned(uploadId: string, userId: string, key: string): void;
  /** Delete a binding. Idempotent; an unknown `uploadId` is a no-op. */
  remove(uploadId: string): void;
  /** Delete every binding. Exists for test isolation of the module singleton. */
  clear(): void;
}

export interface MultipartUploadOwnershipStoreOptions {
  readonly ttlMs?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

interface MultipartUploadSessionEntry extends MultipartUploadBinding {
  readonly expiresAt: number;
}

// ── Public Constants ──

/** Session lifetime, matching the scheduled incomplete-upload cleanup threshold (24 hours). */
export const MULTIPART_UPLOAD_SESSION_TTL_MS = 86_400_000;

/** Hard cap on live bindings; the oldest are evicted once it is reached. */
export const MULTIPART_UPLOAD_SESSION_MAX_ENTRIES = 10_000;

const SESSION_NOT_FOUND_MESSAGE = "Multipart upload session not found";

// ── Public API ──

/**
 * Creates a bounded, process-local multipart ownership store.
 *
 * Bindings live only in this process: after a restart, or on another instance, every
 * earlier session is unknown and is never authorized by key alone. The default clock is
 * read lazily on each call so fake timers apply in route tests. A shared store for
 * multi-instance deployment is deliberately not built here; it can keep this interface.
 */
export const createMultipartUploadOwnershipStore = (
  options?: MultipartUploadOwnershipStoreOptions,
): MultipartUploadOwnershipStore => {
  const ttlMs = options?.ttlMs ?? MULTIPART_UPLOAD_SESSION_TTL_MS;
  const maxEntries = options?.maxEntries ?? MULTIPART_UPLOAD_SESSION_MAX_ENTRIES;
  const now = options?.now ?? (() => Date.now());
  // Insertion-ordered: the first key is always the oldest entry, because a fixed TTL
  // expires entries in the order they were added.
  const sessions = new Map<string, MultipartUploadSessionEntry>();

  const register = (binding: MultipartUploadBinding): void => {
    const timestamp = now();
    // A re-registered ID takes the newest position instead of keeping its old rank.
    sessions.delete(binding.uploadId);

    for (const [uploadId, entry] of sessions) {
      if (timestamp >= entry.expiresAt) sessions.delete(uploadId);
    }
    while (sessions.size >= maxEntries) {
      const oldestUploadId = sessions.keys().next().value;
      if (oldestUploadId === undefined) break;
      sessions.delete(oldestUploadId);
    }

    sessions.set(binding.uploadId, { ...binding, expiresAt: timestamp + ttlMs });
  };

  const assertOwned = (uploadId: string, userId: string, key: string): void => {
    const entry = sessions.get(uploadId);
    if (!entry) throw new NotFoundError(SESSION_NOT_FOUND_MESSAGE);

    if (now() >= entry.expiresAt) {
      sessions.delete(uploadId);
      throw new NotFoundError(SESSION_NOT_FOUND_MESSAGE);
    }

    // Both comparisons are load-bearing: the user binds the session to its initiator,
    // and the key stops a valid session ID being paired with another object.
    if (entry.userId !== userId || entry.key !== key) {
      throw new NotFoundError(SESSION_NOT_FOUND_MESSAGE);
    }
  };

  const remove = (uploadId: string): void => {
    sessions.delete(uploadId);
  };

  const clear = (): void => {
    sessions.clear();
  };

  return { register, assertOwned, remove, clear };
};

/** Process-local ownership bindings used by the multipart upload routes. */
export const multipartUploadOwnership: MultipartUploadOwnershipStore =
  createMultipartUploadOwnershipStore();
