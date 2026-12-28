import { createHash } from "node:crypto";

import { describe, it, expect, vi, afterEach } from "vitest";

import { OAUTH_STATE_MAX_ENTRIES } from "../../src/lib/oauth-state-store.js";

// ── Mock State ──

const mockDbSelect = vi.fn();
const mockDbInsert = vi.fn();
const mockDbUpdate = vi.fn();
const mockDnsLookup = vi.fn();

// ── Setup Factory ──

const setupService = async () => {
  mockDnsLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  vi.doMock("node:dns/promises", () => ({ lookup: mockDnsLookup }));

  vi.doMock("../../src/db/connection.js", () => ({
    db: {
      select: mockDbSelect,
      insert: mockDbInsert,
      update: mockDbUpdate,
    },
    sql: vi.fn(),
  }));

  vi.doMock("../../src/db/schema/mastodon.schema.js", () => ({
    mastodonApps: {
      instanceDomain: "instance_domain",
      clientId: "client_id",
      clientSecret: "client_secret",
    },
  }));

  vi.doMock("../../src/db/schema/user.schema.js", () => ({
    users: {
      id: "id",
      name: "name",
      email: "email",
      emailVerified: "email_verified",
      image: "image",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    accounts: {
      id: "id",
      userId: "user_id",
      accountId: "account_id",
      providerId: "provider_id",
      accessToken: "access_token",
      updatedAt: "updated_at",
    },
    sessions: {
      id: "id",
      userId: "user_id",
      token: "token",
      expiresAt: "expires_at",
      ipAddress: "ip_address",
      userAgent: "user_agent",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  }));

  vi.doMock("../../src/config.js", () => ({
    config: {
      BETTER_AUTH_URL: "http://localhost:3080",
      MASTODON_REDIRECT_URI: undefined,
    },
  }));

  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: {
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
    },
  }));

  return await import("../../src/services/mastodon-auth.js");
};

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  vi.resetAllMocks();
});

// ── DB Chain Helpers ──

const OFFLINE_INSTANCE = "offline.example";

const UNREACHABLE_MESSAGE = "Could not reach the Mastodon instance";

const cachedApp = { instanceDomain: OFFLINE_INSTANCE, clientId: "app-id", clientSecret: "app-secret" };

const buildSelectChain = (rows: unknown[]) => ({
  from: vi.fn().mockReturnValue({
    where: vi.fn().mockResolvedValue(rows),
  }),
});

const buildInsertChain = () => ({
  values: vi.fn().mockReturnValue({
    onConflictDoNothing: vi.fn().mockResolvedValue([]),
  }),
});

const buildInsertNoReturnChain = () => ({
  values: vi.fn().mockResolvedValue([]),
});

const buildUpdateChain = () => ({
  set: vi.fn().mockReturnValue({
    where: vi.fn().mockResolvedValue([]),
  }),
});

// ── App Registration ──

describe("getOrRegisterApp", () => {
  it("returns cached app from DB when found", async () => {
    const { getOrRegisterApp } = await setupService();

    mockDbSelect.mockReturnValue(
      buildSelectChain([
        { instanceDomain: "mastodon.social", clientId: "cached-id", clientSecret: "cached-secret" },
      ]),
    );

    const result = await getOrRegisterApp("mastodon.social", "http://localhost:3080/api/auth/mastodon/callback");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.client_id).toBe("cached-id");
      expect(result.value.client_secret).toBe("cached-secret");
    }
  });

  it("registers new app and caches it when not found", async () => {
    const { getOrRegisterApp } = await setupService();

    // DB returns empty (no cached app)
    mockDbSelect.mockReturnValue(buildSelectChain([]));
    mockDbInsert.mockReturnValue(buildInsertChain());

    const mockRegistration = { client_id: "new-id", client_secret: "new-secret" };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockRegistration,
      }),
    );

    const result = await getOrRegisterApp("mastodon.social", "http://localhost:3080/api/auth/mastodon/callback");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.client_id).toBe("new-id");
      expect(result.value.client_secret).toBe("new-secret");
    }
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledWith(
      "https://mastodon.social/api/v1/apps",
      expect.objectContaining({
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );

    vi.unstubAllGlobals();
  });

  it("returns MASTODON_UNREACHABLE error when fetch throws", async () => {
    const { getOrRegisterApp } = await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([]));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network error")),
    );

    const result = await getOrRegisterApp("mastodon.social", "http://localhost:3080/api/auth/mastodon/callback");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_UNREACHABLE");
      expect(result.error.message).toBe(UNREACHABLE_MESSAGE);
    }

    // The caller-supplied domain stays a logged structured field, never message text.
    const { rootLogger } = await import("../../src/logging/logger.js");
    expect(rootLogger.error).toHaveBeenCalledWith(
      { instanceDomain: "mastodon.social", error: "Network error" },
      "Mastodon app registration fetch failed",
    );

    vi.unstubAllGlobals();
  });

  it("returns MASTODON_REGISTRATION_FAILED when instance returns non-ok", async () => {
    const { getOrRegisterApp } = await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([]));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 422 }),
    );

    const result = await getOrRegisterApp("mastodon.social", "http://localhost:3080/api/auth/mastodon/callback");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_REGISTRATION_FAILED");
    }

    vi.unstubAllGlobals();
  });
});

// ── startMastodonAuth ──

describe("startMastodonAuth", () => {
  it.each(["127.0.0.1", "10.0.0.8", "169.254.1.1", "100.64.0.1", "::ffff:127.0.0.1"])(
    "refuses an instance resolving to non-public address %s before database or network work",
    async (address) => {
      const { startMastodonAuth } = await setupService();
      mockDnsLookup.mockResolvedValue([{ address, family: address.includes(":") ? 6 : 4 }]);
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      const result = await startMastodonAuth("private.example");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("MASTODON_INSTANCE_NOT_PUBLIC");
        expect(result.error.statusCode).toBe(400);
      }
      expect(mockDbSelect).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      vi.unstubAllGlobals();
    },
  );

  it("refuses a mixed public and private DNS answer before database or network work", async () => {
    const { startMastodonAuth } = await setupService();
    mockDnsLookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await startMastodonAuth("rebinding.example");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_INSTANCE_NOT_PUBLIC");
    }
    expect(mockDbSelect).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("returns authorization URL with state", async () => {
    const { startMastodonAuth } = await setupService();

    // DB returns cached app
    mockDbSelect.mockReturnValue(
      buildSelectChain([
        { instanceDomain: "mastodon.social", clientId: "app-id", clientSecret: "app-secret" },
      ]),
    );

    const result = await startMastodonAuth("mastodon.social");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.authorizationUrl).toContain("mastodon.social");
      expect(result.value.authorizationUrl).toContain("oauth/authorize");
      expect(result.value.authorizationUrl).toContain("client_id=app-id");
      expect(result.value.state).toBeTruthy();
      expect(typeof result.value.state).toBe("string");
      const authorizationUrl = new URL(result.value.authorizationUrl);
      expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe("S256");
      expect(authorizationUrl.searchParams.get("code_challenge")).toMatch(
        /^[A-Za-z0-9_-]{43}$/,
      );
      expect(authorizationUrl.searchParams.has("code_verifier")).toBe(false);
    }
  });

  it("propagates error when app registration fails", async () => {
    const { startMastodonAuth } = await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([]));

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    const result = await startMastodonAuth("mastodon.social");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_UNREACHABLE");
    }

    vi.unstubAllGlobals();
  });
});

// ── handleMastodonCallback ──

describe("handleMastodonCallback", () => {
  it("returns MASTODON_INVALID_STATE for unknown state", async () => {
    const { handleMastodonCallback } = await setupService();

    const result = await handleMastodonCallback("some-code", "unknown-state");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_INVALID_STATE");
    }
  });

  it("returns MASTODON_STATE_EXPIRED for a real token older than ten minutes", async () => {
    const { startMastodonAuth, handleMastodonCallback } = await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([cachedApp]));

    const startResult = await startMastodonAuth(OFFLINE_INSTANCE);
    if (!startResult.ok) throw new Error("startMastodonAuth did not succeed");

    // The store reads the wall clock lazily, so fake timers age the real token.
    vi.useFakeTimers();
    vi.advanceTimersByTime(11 * 60 * 1000);

    mockDbSelect.mockClear();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await handleMastodonCallback("auth-code", startResult.value.state);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_STATE_EXPIRED");
      expect(result.error.statusCode).toBe(400);
    }
    // An expired token is refused before the app lookup or the token exchange.
    expect(mockDbSelect).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("returns a fixed MASTODON_UNREACHABLE message when the token exchange fetch throws", async () => {
    const { startMastodonAuth, handleMastodonCallback } = await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([cachedApp]));
    const startResult = await startMastodonAuth(OFFLINE_INSTANCE);
    if (!startResult.ok) throw new Error("startMastodonAuth did not succeed");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("getaddrinfo ENOTFOUND offline.example")),
    );

    const result = await handleMastodonCallback("auth-code", startResult.value.state);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_UNREACHABLE");
      expect(result.error.message).toBe(UNREACHABLE_MESSAGE);
    }

    vi.unstubAllGlobals();
  });

  it("returns a fixed MASTODON_UNREACHABLE message when the profile fetch throws", async () => {
    const { startMastodonAuth, handleMastodonCallback } = await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([cachedApp]));
    const startResult = await startMastodonAuth(OFFLINE_INSTANCE);
    if (!startResult.ok) throw new Error("startMastodonAuth did not succeed");

    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            access_token: "test-token",
            token_type: "Bearer",
            scope: "read:accounts",
            created_at: Math.floor(Date.now() / 1000),
          }),
        })
        .mockRejectedValueOnce(new Error("socket hang up")),
    );

    const result = await handleMastodonCallback("auth-code", startResult.value.state);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_UNREACHABLE");
      expect(result.error.message).toBe(UNREACHABLE_MESSAGE);
    }

    vi.unstubAllGlobals();
  });

  it("creates a separate user when the synthesized Mastodon email matches an existing account", async () => {
    const { startMastodonAuth, handleMastodonCallback } = await setupService();

    // Two app-cache reads precede the linked-account lookup. The vulnerable fourth read
    // finds a credential user whose email matches the unverified Mastodon placeholder.
    let selectCallCount = 0;
    mockDbSelect.mockImplementation(() => {
      selectCallCount++;
      // Call 1 (startMastodonAuth → getOrRegisterApp): return cached app
      // Call 2 (handleMastodonCallback → getOrRegisterApp): return cached app
      // Call 3 (accounts lookup): return empty (no existing linked account).
      if (selectCallCount <= 2) {
        return buildSelectChain([
          { instanceDomain: "mastodon.social", clientId: "app-id", clientSecret: "app-secret" },
        ]);
      }
      if (selectCallCount === 3) return buildSelectChain([]);
      return buildSelectChain([{ id: "existing-credential-user", email: "testuser@mastodon.social" }]);
    });

    const userInsertValues = vi.fn().mockResolvedValue([]);
    mockDbInsert
      .mockImplementationOnce(() => ({ values: userInsertValues }))
      .mockImplementation(() => buildInsertNoReturnChain());

    const fetchMock = vi.fn();
    vi.stubGlobal(
      "fetch",
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            access_token: "test-token",
            token_type: "Bearer",
            scope: "read:accounts",
            created_at: Math.floor(Date.now() / 1000),
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            id: "12345",
            username: "testuser",
            acct: "testuser",
            display_name: "Test User",
            avatar: null,
          }),
        }),
    );

    const startResult = await startMastodonAuth("mastodon.social");
    expect(startResult.ok).toBe(true);
    if (!startResult.ok) return;

    const result = await handleMastodonCallback("auth-code", startResult.value.state);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.userId).not.toBe("existing-credential-user");
      expect(result.value.sessionToken).toBeTruthy();
      expect(result.value.sessionId).toBeTruthy();
      expect(result.value.expiresAt).toBeInstanceOf(Date);
    }
    expect(userInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        email: expect.not.stringMatching(/^testuser@mastodon\.social$/),
        emailVerified: false,
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://mastodon.social/oauth/token",
      expect.objectContaining({
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://mastodon.social/api/v1/accounts/verify_credentials",
      expect.objectContaining({
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );

    // The verifier stays in the consumed state entry and is revealed only to the token endpoint.
    const tokenBody = fetchMock.mock.calls[0]?.[1]?.body;
    if (typeof tokenBody !== "string") throw new Error("Expected a JSON token request");
    const parsedBody: unknown = JSON.parse(tokenBody);
    if (typeof parsedBody !== "object" || parsedBody === null || !("code_verifier" in parsedBody)) {
      throw new Error("Expected a PKCE verifier in the token request");
    }
    const { code_verifier: codeVerifier } = parsedBody;
    if (typeof codeVerifier !== "string") throw new Error("Expected a string PKCE verifier");
    const authorizationUrl = new URL(startResult.value.authorizationUrl);
    expect(authorizationUrl.searchParams.get("code_challenge")).toBe(
      createHash("sha256").update(codeVerifier).digest("base64url"),
    );

    vi.unstubAllGlobals();
  });

  it("links account to existing user on second login", async () => {
    const { startMastodonAuth, handleMastodonCallback } = await setupService();

    const existingAccountRow = {
      id: "account-1",
      userId: "user-1",
      accountId: "testuser@mastodon.social",
      providerId: "mastodon",
      accessToken: "old-token",
      updatedAt: new Date(),
    };

    let selectCallCount = 0;
    mockDbSelect.mockImplementation(() => {
      selectCallCount++;
      if (selectCallCount <= 2) {
        // getOrRegisterApp calls
        return buildSelectChain([
          { instanceDomain: "mastodon.social", clientId: "app-id", clientSecret: "app-secret" },
        ]);
      }
      // accounts lookup — return existing account
      return buildSelectChain([existingAccountRow]);
    });

    mockDbInsert.mockReturnValue(buildInsertNoReturnChain());
    mockDbUpdate.mockReturnValue(buildUpdateChain());

    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            access_token: "new-token",
            token_type: "Bearer",
            scope: "read:accounts",
            created_at: Math.floor(Date.now() / 1000),
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            id: "12345",
            username: "testuser",
            acct: "testuser",
            display_name: "Test User",
            avatar: null,
          }),
        }),
    );

    const startResult = await startMastodonAuth("mastodon.social");
    expect(startResult.ok).toBe(true);
    if (!startResult.ok) return;

    const result = await handleMastodonCallback("auth-code", startResult.value.state);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.userId).toBe("user-1");
    }

    vi.unstubAllGlobals();
  });
});

// ── Bounded state store ──

describe("bounded state store", () => {
  it("evicts the oldest state beyond the cap and refuses it before app lookup or token exchange", async () => {
    const { startMastodonAuth, handleMastodonCallback } = await setupService();

    // A cached app keeps every fill start off the network.
    mockDbSelect.mockReturnValue(buildSelectChain([cachedApp]));

    const oldest = await startMastodonAuth(OFFLINE_INSTANCE);
    if (!oldest.ok) throw new Error("startMastodonAuth did not succeed");
    for (let i = 0; i < OAUTH_STATE_MAX_ENTRIES; i++) {
      const fill = await startMastodonAuth(OFFLINE_INSTANCE);
      if (!fill.ok) throw new Error("fill startMastodonAuth did not succeed");
    }

    mockDbSelect.mockClear();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await handleMastodonCallback("auth-code", oldest.value.state);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_INVALID_STATE");
    }
    // The evicted state is refused outright; it never reaches the app lookup or the
    // provider, so it cannot surface as a token-exchange error.
    expect(mockDbSelect).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("clearMastodonAuthStates() invalidates a live token without another database or network call", async () => {
    const { startMastodonAuth, handleMastodonCallback, clearMastodonAuthStates } =
      await setupService();

    mockDbSelect.mockReturnValue(buildSelectChain([cachedApp]));
    const startResult = await startMastodonAuth(OFFLINE_INSTANCE);
    if (!startResult.ok) throw new Error("startMastodonAuth did not succeed");

    mockDbSelect.mockClear();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    clearMastodonAuthStates();

    const result = await handleMastodonCallback("auth-code", startResult.value.state);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MASTODON_INVALID_STATE");
    }
    expect(mockDbSelect).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

// ── cleanExpiredStates ──

describe("cleanExpiredStates", () => {
  it("runs without error on empty store", async () => {
    const { cleanExpiredStates } = await setupService();
    expect(() => cleanExpiredStates()).not.toThrow();
  });
});
