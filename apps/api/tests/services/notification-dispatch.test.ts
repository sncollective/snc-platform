import { describe, it, expect, vi, afterEach } from "vitest";

// ── Module Setup ──

const setupModule = async () => {
  const mockResolveAudience = vi.fn();

  // Preference lookup: db.select().from().where()
  const mockSelectWhere = vi.fn().mockResolvedValue([]);
  const mockSelectFrom = vi.fn(() => ({ where: mockSelectWhere }));
  const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));

  // Audit rows: db.insert().values()
  const mockInsertValues = vi.fn().mockResolvedValue(undefined);
  const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

  const mockDb = { select: mockSelect, insert: mockInsert };

  const mockBossInsert = vi.fn().mockResolvedValue(null);
  const mockGetBoss = vi.fn().mockReturnValue({ insert: mockBossInsert });

  const mockCreateNotifications = vi.fn().mockResolvedValue({ ok: true, value: undefined });
  const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../src/db/schema/notification.schema.js", () => ({
    notificationPreferences: { userId: {}, eventType: {}, channel: {}, enabled: {} },
    notificationJobs: { id: {} },
  }));
  vi.doMock("../../src/jobs/boss.js", () => ({ getBoss: mockGetBoss }));
  vi.doMock("../../src/services/follows.js", () => ({
    resolveAudience: mockResolveAudience,
  }));
  vi.doMock("../../src/services/notification-inbox.js", () => ({
    createNotifications: mockCreateNotifications,
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: mockLogger,
  }));

  const { dispatchNotification } = await import("../../src/services/notification-dispatch.js");

  return {
    dispatchNotification,
    mockResolveAudience,
    mockSelect,
    mockSelectWhere,
    mockInsertValues,
    mockBossInsert,
    mockGetBoss,
    mockCreateNotifications,
    mockLogger,
  };
};

// ── Fixtures ──

const ALICE = { userId: "user-alice", email: "alice@test.com", name: "Alice" };
const BOB = { userId: "user-bob", email: "bob@test.com", name: "Bob" };
const CAROL = { userId: "user-carol", email: "carol@test.com", name: "Carol" };

const GO_LIVE = {
  eventType: "go_live",
  creatorId: "creator-1",
  payload: { creatorName: "Test Creator", liveUrl: "https://example.com/live" },
} as const;

/** The job handed to the queue for `member`, as the send worker receives it. */
const queueJobOf = (member: typeof ALICE, jobId: string) => ({
  data: { jobId, ...member, eventType: "go_live", payload: GO_LIVE.payload },
});

// ── Tests ──

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("dispatchNotification", () => {
  it("is a no-op when pg-boss is not started", async () => {
    const { dispatchNotification, mockGetBoss, mockResolveAudience, mockSelect, mockLogger } =
      await setupModule();
    mockGetBoss.mockReturnValueOnce(null);

    await dispatchNotification(GO_LIVE);

    expect(mockResolveAudience).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith(expect.stringContaining("pg-boss not started"));
  });

  it("reads the email preferences once for the whole audience and skips the members opted out", async () => {
    const {
      dispatchNotification,
      mockResolveAudience,
      mockSelect,
      mockSelectWhere,
      mockBossInsert,
    } = await setupModule();
    mockResolveAudience.mockResolvedValue([ALICE, BOB, CAROL]);
    // Bob opted out; Alice and Carol have no preference row and stay opted in.
    mockSelectWhere.mockResolvedValueOnce([{ userId: BOB.userId }]);

    await dispatchNotification(GO_LIVE);

    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(mockBossInsert).toHaveBeenCalledTimes(1);
    const jobs = mockBossInsert.mock.calls[0]?.[1];
    expect(jobs.map((job: { data: typeof ALICE }) => job.data.userId)).toEqual([
      ALICE.userId,
      CAROL.userId,
    ]);
  });

  it("records the audit rows before enqueueing one queue batch that carries each recipient's job", async () => {
    const { dispatchNotification, mockResolveAudience, mockInsertValues, mockBossInsert } =
      await setupModule();
    mockResolveAudience.mockResolvedValue([ALICE, CAROL]);
    mockInsertValues.mockImplementationOnce(async () => {
      // The send worker records delivery against the audit row: it has to exist first.
      expect(mockBossInsert).not.toHaveBeenCalled();
    });

    await dispatchNotification(GO_LIVE);

    expect(mockInsertValues).toHaveBeenCalledTimes(1);
    const auditRows = mockInsertValues.mock.calls[0]?.[0];
    expect(auditRows).toHaveLength(2);
    for (const [index, member] of [ALICE, CAROL].entries()) {
      const auditRow = auditRows[index];
      expect(auditRow).toMatchObject({
        userId: member.userId,
        eventType: "go_live",
        channel: "email",
        payload: GO_LIVE.payload,
      });
      expect(auditRow.id).toEqual(expect.any(String));
      expect(mockBossInsert).toHaveBeenCalledWith(
        "notification/send",
        expect.arrayContaining([queueJobOf(member, auditRow.id)]),
      );
    }
    expect(new Set(auditRows.map((row: { id: string }) => row.id)).size).toBe(2);
  });

  it("creates one inbox notification per opted-in recipient in a single batch", async () => {
    const {
      dispatchNotification,
      mockResolveAudience,
      mockSelectWhere,
      mockCreateNotifications,
    } = await setupModule();
    // Bob opted out of the email: he drops out of the inbox batch with it.
    mockResolveAudience.mockResolvedValue([ALICE, BOB, CAROL]);
    mockSelectWhere.mockResolvedValueOnce([{ userId: BOB.userId }]);

    await dispatchNotification({
      eventType: "go_live",
      creatorId: "creator-1",
      payload: { creatorName: "Test Creator", channelSlug: "test-creator" },
    });

    const expected = {
      type: "go_live",
      title: "Stream is live!",
      body: "Test Creator is streaming",
      actionUrl: "/creators/test-creator",
    };
    expect(mockCreateNotifications).toHaveBeenCalledTimes(1);
    expect(mockCreateNotifications).toHaveBeenCalledWith([
      { ...expected, userId: ALICE.userId },
      { ...expected, userId: CAROL.userId },
    ]);
  });

  it("keeps a failed inbox batch from failing the dispatch, and reports it", async () => {
    const {
      dispatchNotification,
      mockResolveAudience,
      mockCreateNotifications,
      mockBossInsert,
      mockLogger,
    } = await setupModule();
    mockResolveAudience.mockResolvedValue([ALICE]);
    mockCreateNotifications.mockRejectedValueOnce(new Error("inbox unavailable"));

    await expect(dispatchNotification(GO_LIVE)).resolves.toBeUndefined();

    expect(mockBossInsert).toHaveBeenCalledTimes(1);
    expect(mockLogger.warn).toHaveBeenCalledWith(
      { err: expect.any(Error), eventType: "go_live", creatorId: "creator-1" },
      "Inbox notification batch failed",
    );
  });

  it("writes nothing when every member has opted out", async () => {
    const {
      dispatchNotification,
      mockResolveAudience,
      mockSelectWhere,
      mockInsertValues,
      mockBossInsert,
      mockCreateNotifications,
      mockLogger,
    } = await setupModule();
    mockResolveAudience.mockResolvedValue([ALICE, BOB]);
    mockSelectWhere.mockResolvedValueOnce([{ userId: ALICE.userId }, { userId: BOB.userId }]);

    await dispatchNotification(GO_LIVE);

    expect(mockInsertValues).not.toHaveBeenCalled();
    expect(mockBossInsert).not.toHaveBeenCalled();
    expect(mockCreateNotifications).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(
      { eventType: "go_live", creatorId: "creator-1", enqueued: 0 },
      "Notification jobs enqueued",
    );
  });

  it("skips the preference lookup and every write for an empty audience", async () => {
    const {
      dispatchNotification,
      mockResolveAudience,
      mockSelect,
      mockInsertValues,
      mockBossInsert,
      mockCreateNotifications,
    } = await setupModule();
    mockResolveAudience.mockResolvedValue([]);

    await dispatchNotification(GO_LIVE);

    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockInsertValues).not.toHaveBeenCalled();
    expect(mockBossInsert).not.toHaveBeenCalled();
    expect(mockCreateNotifications).not.toHaveBeenCalled();
  });

  it("enqueues nothing when the audit insert fails", async () => {
    const {
      dispatchNotification,
      mockResolveAudience,
      mockInsertValues,
      mockBossInsert,
      mockCreateNotifications,
    } = await setupModule();
    mockResolveAudience.mockResolvedValue([ALICE, CAROL]);
    mockInsertValues.mockRejectedValueOnce(new Error("audit insert failed"));

    await expect(dispatchNotification(GO_LIVE)).rejects.toThrow("audit insert failed");

    expect(mockBossInsert).not.toHaveBeenCalled();
    expect(mockCreateNotifications).not.toHaveBeenCalled();
  });
});
