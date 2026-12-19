import { afterEach, describe, expect, it, vi } from "vitest";

const mockCloseSession = vi.fn();
const mockTeardownLiveChannel = vi.fn();
const mockLogger = { warn: vi.fn() };

const freshSession = {
  sessionId: "session-a",
  creatorId: "creator-a",
  srsClientId: "client-a",
  startedAt: new Date(),
};

const matureSession = {
  ...freshSession,
  startedAt: new Date(Date.now() - 20_000),
};

const selectChain = (rows: unknown[]) => {
  const chain = Promise.resolve(rows) as Promise<unknown[]> & {
    orderBy: () => typeof chain;
    limit: () => typeof chain;
    for: () => Promise<unknown[]>;
  };
  chain.orderBy = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.for = vi.fn(() => Promise.resolve(rows));
  return chain;
};

const setupService = async (options?: {
  readonly selectRows?: readonly unknown[][];
  readonly txSelectRows?: readonly unknown[][];
  readonly srsApiUrl?: string;
}) => {
  const selectRows = [...(options?.selectRows ?? [])];
  const txSelectRows = [...(options?.txSelectRows ?? [])];
  const select = vi.fn(() => ({
    from: vi.fn(() => {
      const where = vi.fn(() => selectChain(selectRows.shift() ?? []));
      return {
        where,
        innerJoin: vi.fn(() => ({ where })),
      };
    }),
  }));
  const txSelect = vi.fn(() => ({
    from: vi.fn(() => ({
      where: vi.fn(() => selectChain(txSelectRows.shift() ?? [])),
    })),
  }));
  const updateWhere = vi.fn().mockResolvedValue([]);
  const updateSet = vi.fn().mockReturnValue({ where: updateWhere });
  const update = vi.fn().mockReturnValue({ set: updateSet });
  const txUpdateWhere = vi.fn().mockResolvedValue([]);
  const txUpdateSet = vi.fn().mockReturnValue({ where: txUpdateWhere });
  const txUpdate = vi.fn().mockReturnValue({ set: txUpdateSet });
  const tx = { select: txSelect, update: txUpdate };
  const transaction = vi.fn().mockImplementation(
    async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
  );

  vi.doMock("../../src/config.js", () => ({
    config: { SRS_API_URL: options?.srsApiUrl ?? "http://srs.test:1985" },
  }));
  vi.doMock("../../src/db/connection.js", () => ({
    db: { select, update, transaction },
  }));
  vi.doMock("../../src/db/schema/creator.schema.js", () => ({
    creatorProfiles: {
      id: "id",
      displayName: "displayName",
      handle: "handle",
      status: "status",
    },
  }));
  vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
    channels: {
      id: "channel-id",
      role: "role",
      isActive: "isActive",
      featuredLiveCreatorId: "featuredLiveCreatorId",
    },
    streamSessions: {
      id: "session-id",
      creatorId: "creatorId",
      srsClientId: "srsClientId",
      startedAt: "startedAt",
      endedAt: "endedAt",
      carriedOnBroadcast: "carriedOnBroadcast",
    },
  }));
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));
  vi.doMock("../../src/services/stream-lifecycle.js", () => ({
    teardownLiveChannel: mockTeardownLiveChannel.mockResolvedValue(undefined),
  }));
  vi.doMock("../../src/services/stream-sessions.js", () => ({
    closeSession: mockCloseSession.mockResolvedValue({ ok: true, value: undefined }),
  }));

  const service = await import("../../src/services/broadcast-carry.js");
  return { service, select, transaction, update, updateSet, txUpdate, txUpdateSet };
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const successfulForceRows = (featuredLiveCreatorId: string | null = null) => ({
  selectRows: [
    [freshSession],
    [freshSession],
    [{ featuredLiveCreatorId }],
    [{ id: "creator-b", displayName: "Bea", handle: "bea" }],
    [],
  ],
  txSelectRows: [
    [{ id: "broadcast-1" }],
    [freshSession],
  ],
});

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("reconcileActiveCarriedSessions", () => {
  it("returns immediately without SRS when no carry is open", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { service } = await setupService({ selectRows: [[]] });

    await expect(service.reconcileActiveCarriedSessions()).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not reconcile a session inside the 15-second startup grace window", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { service } = await setupService({ selectRows: [[freshSession]] });

    const result = await service.reconcileActiveCarriedSessions();

    expect(result).toEqual([freshSession]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockCloseSession).not.toHaveBeenCalled();
  });

  it("closes a mature carried session that SRS confirms is no longer publishing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ streams: [] })));
    const { service } = await setupService({ selectRows: [[matureSession]] });

    await expect(service.reconcileActiveCarriedSessions()).resolves.toEqual([]);

    expect(mockCloseSession).toHaveBeenCalledWith({
      srsClientId: "client-a",
      callbackPayload: { reason: "reconciled_stale_carry" },
    });
    expect(mockTeardownLiveChannel).toHaveBeenCalledWith("client-a");
  });

  it("preserves a mature session when its active SRS publisher is present", async () => {
    const staleMatureSession = {
      ...matureSession,
      sessionId: "session-stale",
      creatorId: "creator-stale",
      srsClientId: "client-stale",
      startedAt: matureSession.startedAt,
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({
      streams: [
        { publish: { active: false } },
        { publish: { active: true, cid: "client-a" } },
      ],
    })));
    const { service } = await setupService({
      selectRows: [[matureSession, staleMatureSession]],
    });

    await expect(service.reconcileActiveCarriedSessions()).resolves.toEqual([matureSession]);
    expect(mockCloseSession).toHaveBeenCalledOnce();
    expect(mockCloseSession).toHaveBeenCalledWith({
      srsClientId: "client-stale",
      callbackPayload: { reason: "reconciled_stale_carry" },
    });
    expect(mockTeardownLiveChannel).toHaveBeenCalledOnce();
    expect(mockTeardownLiveChannel).toHaveBeenCalledWith("client-stale");
  });

  it("fails safe when an active SRS publisher has no client id", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({
      streams: [{ publish: { active: true } }],
    })));
    const { service } = await setupService({ selectRows: [[matureSession]] });

    await expect(service.reconcileActiveCarriedSessions()).resolves.toEqual([matureSession]);
    expect(mockCloseSession).not.toHaveBeenCalled();
    expect(mockTeardownLiveChannel).not.toHaveBeenCalled();
  });

  it("fails safe and preserves the session when SRS is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("SRS unavailable")));
    const { service } = await setupService({ selectRows: [[matureSession]] });

    await expect(service.reconcileActiveCarriedSessions()).resolves.toEqual([matureSession]);
    expect(mockCloseSession).not.toHaveBeenCalled();
  });
});

describe("getBroadcastFeaturedLiveCreator", () => {
  it("derives the lock and carried creator from an open session when selection is null", async () => {
    const { service } = await setupService({
      selectRows: [
        [{ featuredLiveCreatorId: null }],
        [{ id: "creator-b", displayName: "Bea", handle: "bea" }],
        [{ creatorId: "creator-a", displayName: "Archived Alex", handle: "alex" }],
      ],
    });

    await expect(service.getBroadcastFeaturedLiveCreator()).resolves.toEqual({
      featuredLiveCreatorId: null,
      isFeaturedCreatorLive: true,
      carriedCreator: { id: "creator-a", displayName: "Archived Alex", handle: "alex" },
      creators: [{ id: "creator-b", displayName: "Bea", handle: "bea" }],
    });
  });
});

describe("setBroadcastFeaturedLiveCreator", () => {
  it("returns 409 without writes when another creator's carry is open", async () => {
    const { service, transaction, txUpdate } = await setupService({
      selectRows: [[freshSession], [freshSession]],
      txSelectRows: [[{ id: "broadcast-1" }], [freshSession]],
    });

    const result = await service.setBroadcastFeaturedLiveCreator(null);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.statusCode).toBe(409);
      expect(result.error.code).toBe("FEATURED_CREATOR_LIVE");
    }
    expect(transaction).toHaveBeenCalledOnce();
    expect(txUpdate).not.toHaveBeenCalled();
  });

  it("returns 409 without writes when the mature carry is active in SRS", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({
      streams: [
        { publish: { active: false } },
        { publish: { active: true, cid: "client-a" } },
      ],
    })));
    const { service, txUpdate } = await setupService({
      selectRows: [[matureSession], [matureSession]],
      txSelectRows: [[{ id: "broadcast-1" }], [matureSession]],
    });

    const result = await service.setBroadcastFeaturedLiveCreator(null);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.statusCode).toBe(409);
      expect(result.error.code).toBe("FEATURED_CREATOR_LIVE");
    }
    expect(mockCloseSession).not.toHaveBeenCalled();
    expect(txUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ["success", jsonResponse({ code: 0 })],
    ["already absent", jsonResponse({ code: 2049 })],
    ["HTTP 404", jsonResponse(null, 404)],
  ] as const)("force-clears after SRS confirms %s", async (_name, response) => {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    const { service, txUpdateSet } = await setupService(successfulForceRows());

    const result = await service.setBroadcastFeaturedLiveCreator(null, { force: true });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://srs.test:1985/api/v1/clients/client-a",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(txUpdateSet).toHaveBeenNthCalledWith(1, { carriedOnBroadcast: false });
    expect(txUpdateSet).toHaveBeenNthCalledWith(2, {
      featuredLiveCreatorId: null,
      updatedAt: expect.any(Date),
    });
  });

  it("does not unlock carry when SRS returns HTTP 200 with code 500", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ code: 500 })));
    const { service, transaction, txUpdate, update } = await setupService({
      selectRows: [[freshSession], [freshSession]],
    });

    const result = await service.setBroadcastFeaturedLiveCreator(null, { force: true });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.statusCode).toBe(502);
      expect(result.error.code).toBe("SRS_KICK_FAILED");
    }
    expect(transaction).not.toHaveBeenCalled();
    expect(txUpdate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects an invalid SRS success payload without mutating the lock", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({})));
    const { service, transaction } = await setupService({
      selectRows: [[freshSession], [freshSession]],
    });

    const result = await service.setBroadcastFeaturedLiveCreator(null, { force: true });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("SRS_KICK_FAILED");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("returns 502 without fetching when SRS_API_URL is unset", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { service, transaction } = await setupService({
      srsApiUrl: "",
      selectRows: [[freshSession], [freshSession]],
    });

    const result = await service.setBroadcastFeaturedLiveCreator(null, { force: true });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.statusCode).toBe(502);
      expect(result.error.message).toContain("SRS_API_URL is not configured");
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("validates creator existence and active status before writing", async () => {
    const missing = await setupService({ selectRows: [[], []] });
    const missingResult = await missing.service.setBroadcastFeaturedLiveCreator("missing");
    expect(missingResult.ok).toBe(false);
    if (!missingResult.ok) expect(missingResult.error.statusCode).toBe(404);

    vi.resetModules();
    const inactive = await setupService({
      selectRows: [[], [{ status: "inactive" }]],
    });
    const inactiveResult = await inactive.service.setBroadcastFeaturedLiveCreator("creator-a");
    expect(inactiveResult.ok).toBe(false);
    if (!inactiveResult.ok) expect(inactiveResult.error.statusCode).toBe(400);
    expect(inactive.transaction).not.toHaveBeenCalled();
  });

  it("refuses a newly arrived unconfirmed carry instead of clearing it", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ code: 0 })));
    const newSession = { ...freshSession, sessionId: "session-new", srsClientId: "client-new" };
    const { service, txUpdate } = await setupService({
      selectRows: [[freshSession], [freshSession]],
      txSelectRows: [[{ id: "broadcast-1" }], [freshSession, newSession]],
    });

    const result = await service.setBroadcastFeaturedLiveCreator(null, { force: true });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.statusCode).toBe(409);
    expect(txUpdate).not.toHaveBeenCalled();
  });
});
