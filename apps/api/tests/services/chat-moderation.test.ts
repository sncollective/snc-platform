import { afterEach, describe, expect, it, vi } from "vitest";

const mockDbSelect = vi.fn();
const mockDbInsert = vi.fn();
const mockDbUpdate = vi.fn();
const mockCanModerateRoom = vi.fn();
const mockIsUserBanned = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

const setupService = async () => {
  vi.doMock("../../src/db/connection.js", () => ({
    db: {
      select: mockDbSelect,
      insert: mockDbInsert,
      update: mockDbUpdate,
    },
  }));
  vi.doMock("../../src/db/schema/chat.schema.js", () => ({
    chatRooms: { id: "id" },
    chatModerationActions: {
      roomId: "roomId",
      targetUserId: "targetUserId",
      action: "action",
      createdAt: "createdAt",
      expiresAt: "expiresAt",
    },
  }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({
    users: { id: "id", name: "name" },
  }));
  vi.doMock("../../src/services/chat-moderation-auth.js", () => ({
    canModerateRoom: mockCanModerateRoom,
    isUserBanned: mockIsUserBanned,
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: mockLogger,
  }));

  return import("../../src/services/chat-moderation.js");
};

const makeActionRow = (action: "timeout" | "ban" | "unban") => ({
  id: `moderation-${action}-1`,
  roomId: "room-1",
  targetUserId: "user-target",
  targetUserName: "Target User",
  moderatorUserId: "user-moderator",
  moderatorUserName: "Moderator User",
  action,
  durationSeconds: action === "timeout" ? 300 : null,
  reason: action === "unban" ? null : "Rule violation",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  expiresAt: action === "timeout" ? new Date("2026-12-01T00:05:00Z") : null,
});

const mockTargetUserAndInsert = (action: "timeout" | "ban" | "unban") => {
  mockDbSelect.mockReturnValueOnce({
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue([{ name: "Target User" }]),
    }),
  });
  mockDbInsert.mockReturnValueOnce({
    values: vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([makeActionRow(action)]),
    }),
  });
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("chat moderation audit logs", () => {
  it("logs a timeout with identifiers and duration only", async () => {
    mockCanModerateRoom.mockResolvedValueOnce({ ok: true });
    mockTargetUserAndInsert("timeout");
    const { timeoutUser } = await setupService();

    const result = await timeoutUser({
      roomId: "room-1",
      targetUserId: "user-target",
      moderatorUserId: "user-moderator",
      moderatorUserName: "Moderator User",
      durationSeconds: 300,
      reason: "Rule violation",
    });

    expect(result.ok).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "chat_user_timed_out",
        roomId: "room-1",
        moderatorUserId: "user-moderator",
        targetUserId: "user-target",
        durationSeconds: 300,
      },
      "Chat user timed out",
    );
  });

  it("logs a ban without the target name or reason", async () => {
    mockCanModerateRoom.mockResolvedValueOnce({ ok: true });
    mockIsUserBanned.mockResolvedValueOnce(false);
    mockTargetUserAndInsert("ban");
    const { banUser } = await setupService();

    const result = await banUser({
      roomId: "room-1",
      targetUserId: "user-target",
      moderatorUserId: "user-moderator",
      moderatorUserName: "Moderator User",
      reason: "Rule violation",
    });

    expect(result.ok).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "chat_user_banned",
        roomId: "room-1",
        moderatorUserId: "user-moderator",
        targetUserId: "user-target",
      },
      "Chat user banned",
    );
  });

  it("logs an unban with the moderator and target identifiers", async () => {
    mockCanModerateRoom.mockResolvedValueOnce({ ok: true });
    mockIsUserBanned.mockResolvedValueOnce(true);
    mockTargetUserAndInsert("unban");
    const { unbanUser } = await setupService();

    const result = await unbanUser({
      roomId: "room-1",
      targetUserId: "user-target",
      moderatorUserId: "user-moderator",
      moderatorUserName: "Moderator User",
    });

    expect(result.ok).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "chat_user_unbanned",
        roomId: "room-1",
        moderatorUserId: "user-moderator",
        targetUserId: "user-target",
      },
      "Chat user unbanned",
    );
  });

  it("logs slow-mode changes with the new duration", async () => {
    mockCanModerateRoom.mockResolvedValueOnce({ ok: true });
    mockDbUpdate.mockReturnValueOnce({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
    });
    const { setSlowMode } = await setupService();

    const result = await setSlowMode({
      roomId: "room-1",
      moderatorUserId: "user-moderator",
      seconds: 15,
    });

    expect(result.ok).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "chat_slow_mode_updated",
        roomId: "room-1",
        moderatorUserId: "user-moderator",
        seconds: 15,
      },
      "Chat slow mode updated",
    );
  });
});
