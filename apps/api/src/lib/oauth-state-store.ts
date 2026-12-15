// ── Public Types ──

export interface OAuthStateStoreOptions {
  readonly ttlMs?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

export type OAuthStateConsumeResult<T> =
  | { readonly status: "valid"; readonly value: T }
  | { readonly status: "invalid" }
  | { readonly status: "expired" };

export interface OAuthStateStore<T> {
  set(state: string, value: T): void;
  consume(state: string): OAuthStateConsumeResult<T>;
  prune(): void;
  clear(): void;
}

interface OAuthStateEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

// ── Public Constants ──

export const OAUTH_STATE_TTL_MS = 600_000;
export const OAUTH_STATE_MAX_ENTRIES = 10_000;

// ── Public API ──

/**
 * Create a bounded, process-local OAuth state store. States expire after a fixed TTL and are
 * consumed before a valid value is returned. Insertion prunes the expired oldest prefix, then
 * evicts oldest-first at capacity so a full store cannot reject every new OAuth flow.
 */
export const createOAuthStateStore = <T>(
  options?: OAuthStateStoreOptions,
): OAuthStateStore<T> => {
  const ttlMs = options?.ttlMs ?? OAUTH_STATE_TTL_MS;
  const maxEntries = options?.maxEntries ?? OAUTH_STATE_MAX_ENTRIES;
  const now = options?.now ?? (() => Date.now());
  const entries = new Map<string, OAuthStateEntry<T>>();

  const set = (state: string, value: T): void => {
    const timestamp = now();
    // Reinsertion gives a repeated token a new insertion position and expiry.
    entries.delete(state);

    // Fixed TTL plus a monotonic clock makes expiry order follow insertion order.
    for (const [key, entry] of entries) {
      if (timestamp < entry.expiresAt) break;
      entries.delete(key);
    }

    while (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      entries.delete(oldestKey);
    }

    entries.set(state, { value, expiresAt: timestamp + ttlMs });
  };

  const consume = (state: string): OAuthStateConsumeResult<T> => {
    const entry = entries.get(state);
    if (!entry) return { status: "invalid" };

    // Delete before either outcome: valid states are single-use and expired states stay gone
    // even if an injected clock subsequently moves backwards.
    entries.delete(state);
    if (now() >= entry.expiresAt) return { status: "expired" };
    return { status: "valid", value: entry.value };
  };

  const prune = (): void => {
    const timestamp = now();
    for (const [key, entry] of entries) {
      if (timestamp >= entry.expiresAt) entries.delete(key);
    }
  };

  const clear = (): void => {
    entries.clear();
  };

  return { set, consume, prune, clear };
};
