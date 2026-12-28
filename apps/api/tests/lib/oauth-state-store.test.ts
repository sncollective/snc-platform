import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createOAuthCodeChallenge,
  createOAuthPkcePair,
  createOAuthStateStore,
  OAUTH_STATE_MAX_ENTRIES,
  OAUTH_STATE_TTL_MS,
} from "../../src/lib/oauth-state-store.js";

const TTL_MS = 600;

/** A store whose clock the test moves by hand. */
const createStore = (maxEntries: number) => {
  const clock = { now: 1_000 };
  const store = createOAuthStateStore<string>({ ttlMs: TTL_MS, maxEntries, now: () => clock.now });
  return { store, clock };
};

describe("OAuth PKCE helpers", () => {
  it("derives the RFC 7636 S256 challenge for the published example verifier", () => {
    expect(
      createOAuthCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("creates unique 256-bit base64url verifiers with matching S256 challenges", () => {
    const first = createOAuthPkcePair();
    const second = createOAuthPkcePair();

    expect(first.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.codeChallenge).toBe(createOAuthCodeChallenge(first.codeVerifier));
    expect(first.codeChallenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second.codeVerifier).not.toBe(first.codeVerifier);
    expect(second.codeChallenge).not.toBe(first.codeChallenge);
  });
});

describe("createOAuthStateStore", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("exposes the ten-minute TTL and 10,000-entry cap the services rely on", () => {
    expect(OAUTH_STATE_TTL_MS).toBe(600_000);
    expect(OAUTH_STATE_MAX_ENTRIES).toBe(10_000);
  });

  it("reads the wall clock lazily by default, so fake timers advance expiry", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const store = createOAuthStateStore<string>();

    store.set("a", "a");
    vi.advanceTimersByTime(OAUTH_STATE_TTL_MS);

    expect(store.consume("a")).toEqual({ status: "expired" });
  });

  it("evicts the insertion-oldest entry once the cap is reached", () => {
    const { store } = createStore(2);

    store.set("oldest", "oldest");
    store.set("middle", "middle");
    store.set("newest", "newest");

    expect(store.consume("oldest")).toEqual({ status: "invalid" });
    expect(store.consume("middle")).toEqual({ status: "valid", value: "middle" });
    expect(store.consume("newest")).toEqual({ status: "valid", value: "newest" });
  });

  it("prunes expired entries on insertion before any live entry is evicted", () => {
    const { store, clock } = createStore(2);

    store.set("expired", "expired");
    clock.now += 100;
    store.set("live", "live");
    // The first entry is exactly expired; the store is at capacity.
    clock.now += TTL_MS - 100;
    store.set("newcomer", "newcomer");

    // The insertion already removed the expired entry; it is unknown, not merely stale.
    expect(store.consume("expired")).toEqual({ status: "invalid" });
    // The expired entry made room, so the live entry was not evicted.
    expect(store.consume("live")).toEqual({ status: "valid", value: "live" });
    expect(store.consume("newcomer")).toEqual({ status: "valid", value: "newcomer" });
  });

  it("expires an entry exactly at its expiry and never resurrects it", () => {
    const { store, clock } = createStore(4);

    store.set("a", "a");
    clock.now += TTL_MS;

    expect(store.consume("a")).toEqual({ status: "expired" });

    // Winding the clock back cannot bring the consumed entry back.
    clock.now -= TTL_MS;

    expect(store.consume("a")).toEqual({ status: "invalid" });
  });

  it("clear() invalidates every outstanding token", () => {
    const { store } = createStore(4);

    store.set("a", "a");
    store.set("b", "b");
    store.clear();

    expect(store.consume("a")).toEqual({ status: "invalid" });
    expect(store.consume("b")).toEqual({ status: "invalid" });
  });

  it("stops insertion pruning at the first live entry, while prune() scans the whole store", () => {
    const seed = (target: ReturnType<typeof createStore>) => {
      // Insertion order a, b, c; the clock moves backwards so b and c expire
      // before a. Only a full scan can tell that the two newer entries are stale.
      target.clock.now = 1_500;
      target.store.set("a", "a");
      target.clock.now = 900;
      target.store.set("b", "b");
      target.clock.now = 1_000;
      target.store.set("c", "c");
      target.clock.now = 1_600;
    };

    // At the cap with a live entry in front, insertion prunes nothing and evicts
    // the insertion-oldest entry, which is the live one.
    const evicting = createStore(3);
    seed(evicting);
    evicting.store.set("d", "d");

    expect(evicting.store.consume("a")).toEqual({ status: "invalid" });
    expect(evicting.store.consume("b")).toEqual({ status: "expired" });
    expect(evicting.store.consume("c")).toEqual({ status: "expired" });
    expect(evicting.store.consume("d")).toEqual({ status: "valid", value: "d" });

    // The same layout after an explicit full scan: the stale entries go, a stays.
    const pruned = createStore(3);
    seed(pruned);
    pruned.store.prune();
    pruned.store.set("d", "d");

    expect(pruned.store.consume("a")).toEqual({ status: "valid", value: "a" });
    expect(pruned.store.consume("b")).toEqual({ status: "invalid" });
    expect(pruned.store.consume("c")).toEqual({ status: "invalid" });
    expect(pruned.store.consume("d")).toEqual({ status: "valid", value: "d" });
  });

  it("gives a repeated token a new insertion position and expiry", () => {
    const { store, clock } = createStore(4);

    store.set("a", "first");
    store.set("b", "b");
    clock.now += TTL_MS - 100;
    store.set("a", "second");
    clock.now += 100;

    expect(store.consume("b")).toEqual({ status: "expired" });
    expect(store.consume("a")).toEqual({ status: "valid", value: "second" });
  });

  it("never extends the fixed TTL, and a valid token is single-use", () => {
    const { store, clock } = createStore(4);

    store.set("a", "a");
    store.consume("missing");
    store.set("b", "b");
    store.prune();
    clock.now += TTL_MS;

    expect(store.consume("a")).toEqual({ status: "expired" });

    store.set("once", "once");
    expect(store.consume("once")).toEqual({ status: "valid", value: "once" });
    expect(store.consume("once")).toEqual({ status: "invalid" });
  });
});
