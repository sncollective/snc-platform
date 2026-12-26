import { describe, it, expect, vi, afterEach } from "vitest";

import { chainablePromise } from "../helpers/db-mock-utils.js";

// ── Fixtures ──

type InviteFixture = {
  id: string;
  type: "creator_owner" | "team_member";
  email: string;
  payload: Record<string, unknown>;
  expiresAt: Date;
  acceptedAt: Date | null;
  tokenHash: string;
  createdBy: string;
  createdAt: Date;
};

const makeInvite = (overrides?: Partial<InviteFixture>): InviteFixture => ({
  id: "inv-1",
  type: "creator_owner",
  email: "invitee@example.com",
  payload: { displayName: "My Creator" },
  expiresAt: new Date(Date.now() + 60_000),
  acceptedAt: null,
  tokenHash: "hash",
  createdBy: "admin",
  createdAt: new Date(),
  ...overrides,
});

// ── Module Setup ──

const setupModule = async (overrides?: {
  emailConfigured?: boolean;
  existingInvite?: InviteFixture | null;
  existingUser?: { email: string } | null;
  claimSucceeds?: boolean;
}) => {
  const emailConfigured = overrides?.emailConfigured ?? true;
  const existingInvite = overrides?.existingInvite ?? null;
  const existingUser = overrides?.existingUser ?? { email: "invitee@example.com" };

  const mockOnConflictDoNothing = vi.fn().mockResolvedValue(undefined);
  const mockInsertValues = vi.fn(() =>
    chainablePromise(undefined, { onConflictDoNothing: mockOnConflictDoNothing }),
  );
  const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

  const mockSelectWhere = vi.fn();
  const mockSelectFrom = vi.fn(() => ({ where: mockSelectWhere }));
  const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));
  mockSelectWhere.mockResolvedValueOnce(existingInvite ? [existingInvite] : []);
  mockSelectWhere.mockResolvedValueOnce(existingUser ? [existingUser] : []);

  const mockUpdateReturning = vi.fn().mockResolvedValue(
    (overrides?.claimSucceeds ?? existingInvite !== null) && existingInvite
      ? [{ id: existingInvite.id }]
      : [],
  );
  const mockUpdateSetWhere = vi.fn(() => ({ returning: mockUpdateReturning }));
  const mockUpdateSet = vi.fn(() => ({ where: mockUpdateSetWhere }));
  const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

  const mockTx = {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
  };
  const mockTransaction = vi.fn(
    async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx),
  );
  const mockDb = { ...mockTx, transaction: mockTransaction };

  vi.doMock("../../src/config.js", () => ({
    config: {
      SMTP_HOST: emailConfigured ? "smtp.example.com" : undefined,
      BETTER_AUTH_URL: "https://app.example.com",
    },
  }));
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../src/db/schema/invite.schema.js", () => ({
    inviteTokens: { tokenHash: {}, acceptedAt: {}, expiresAt: {}, id: {} },
  }));
  vi.doMock("../../src/db/schema/creator.schema.js", () => ({
    creatorProfiles: { handle: {}, id: {} },
    creatorMembers: {},
  }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({
    users: { id: {}, email: {} },
  }));

  const mockSendEmail = vi.fn().mockResolvedValue(undefined);
  vi.doMock("../../src/email/send.js", () => ({
    isEmailConfigured: () => emailConfigured,
    sendEmail: mockSendEmail,
  }));
  vi.doMock("../../src/email/templates/invite.js", () => ({
    formatInviteEmail: vi.fn().mockReturnValue({
      subject: "Test invite",
      html: "<p>invite</p>",
      text: "invite",
    }),
  }));

  const mockGenerateUniqueSlug = vi.fn().mockResolvedValue("test-creator");
  vi.doMock("../../src/services/slug.js", () => ({
    generateUniqueSlug: mockGenerateUniqueSlug,
  }));

  const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));

  const module = await import("../../src/services/invites.js");

  return {
    ...module,
    mockDb,
    mockInsert,
    mockInsertValues,
    mockOnConflictDoNothing,
    mockSelectWhere,
    mockUpdate,
    mockUpdateSetWhere,
    mockUpdateReturning,
    mockTransaction,
    mockSendEmail,
    mockGenerateUniqueSlug,
    mockLogger,
  };
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("createInvite", () => {
  it("returns EMAIL_NOT_CONFIGURED when SMTP not set up", async () => {
    const { createInvite } = await setupModule({ emailConfigured: false });

    const result = await createInvite(
      { type: "creator_owner", email: "a@b.com", displayName: "Test Creator" },
      "user-1",
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("EMAIL_NOT_CONFIGURED");
      expect(result.error.statusCode).toBe(503);
    }
  });

  it("inserts hashed token and sends email for creator_owner invite", async () => {
    const { createInvite, mockInsert, mockInsertValues, mockSendEmail, mockLogger } =
      await setupModule();

    const result = await createInvite(
      { type: "creator_owner", email: "invitee@example.com", displayName: "My Creator" },
      "admin-user",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.email).toBe("invitee@example.com");
      expect(result.value.expiresAt).toBeInstanceOf(Date);
    }
    expect(mockInsert).toHaveBeenCalled();
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "creator_owner",
        email: "invitee@example.com",
        createdBy: "admin-user",
      }),
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "invitee@example.com" }),
    );
    expect(mockSendEmail.mock.calls[0]![0]).not.toHaveProperty("unsubscribeUrl");
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "invite_created",
        actorId: "admin-user",
        inviteId: expect.any(String),
        inviteType: "creator_owner",
      },
      "Invite created and sent",
    );
  });

  it("inserts hashed token for team_member invite", async () => {
    const { createInvite, mockInsertValues } = await setupModule();

    const result = await createInvite(
      { type: "team_member", email: "member@example.com", creatorId: "creator-1", role: "editor" },
      "owner-user",
    );

    expect(result.ok).toBe(true);
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "team_member",
        email: "member@example.com",
        payload: { creatorId: "creator-1", role: "editor" },
      }),
    );
  });
});

describe("validateInvite", () => {
  it("returns INVITE_INVALID when token not found", async () => {
    const { validateInvite } = await setupModule();

    const result = await validateInvite("invalid-token");

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INVITE_INVALID");
  });

  it("returns invite details for a valid token", async () => {
    const invite = makeInvite();
    const { validateInvite } = await setupModule({ existingInvite: invite });

    const result = await validateInvite("raw-token");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toMatchObject({
        id: "inv-1",
        type: "creator_owner",
        email: "invitee@example.com",
      });
    }
  });
});

describe("acceptInvite", () => {
  it("returns INVITE_INVALID when token not found", async () => {
    const { acceptInvite, mockTransaction } = await setupModule();

    const result = await acceptInvite("bad-token", "user-1");

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INVITE_INVALID");
    expect(mockTransaction).toHaveBeenCalledOnce();
  });

  it("returns INVITE_EMAIL_MISMATCH without claiming the invite when the user email differs", async () => {
    const invite = makeInvite({ email: "owner@example.com" });
    const { acceptInvite, mockLogger, mockUpdate, mockInsert } = await setupModule({
      existingInvite: invite,
      existingUser: { email: "different@example.com" },
    });

    const result = await acceptInvite("raw-token", "user-1");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVITE_EMAIL_MISMATCH");
      expect(result.error.statusCode).toBe(403);
    }
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      {
        event: "invite_email_mismatch",
        actorId: "user-1",
        inviteId: "inv-1",
        inviteType: "creator_owner",
      },
      "Invite email mismatch",
    );
  });

  it("rejects a duplicate acceptance when the atomic conditional claim returns no row", async () => {
    const invite = makeInvite();
    const { acceptInvite, mockInsert, mockLogger } = await setupModule({
      existingInvite: invite,
      claimSucceeds: false,
    });

    const result = await acceptInvite("raw-token", "user-1");

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INVITE_INVALID");
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockLogger.info).not.toHaveBeenCalledWith(
      expect.objectContaining({ event: "invite_accepted" }),
      expect.any(String),
    );
  });

  it("allows only one of two concurrent creator_owner acceptances to create a profile", async () => {
    const invite = makeInvite();
    const user = { email: invite.email };
    const {
      acceptInvite,
      mockSelectWhere,
      mockUpdateReturning,
      mockInsertValues,
    } = await setupModule({ existingInvite: invite });

    // Both requests validate before either claims. The claim itself is atomic:
    // the first update wins and the second observes the now-accepted token.
    mockSelectWhere.mockReset();
    mockSelectWhere
      .mockResolvedValueOnce([invite])
      .mockResolvedValueOnce([invite])
      .mockResolvedValueOnce([user])
      .mockResolvedValueOnce([user]);
    let claimed = false;
    mockUpdateReturning.mockImplementation(async () => {
      if (claimed) return [];
      claimed = true;
      return [{ id: invite.id }];
    });

    const results = await Promise.all([
      acceptInvite("raw-token", "user-1"),
      acceptInvite("raw-token", "user-1"),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const rejected = results.find((result) => !result.ok);
    expect(rejected).toBeDefined();
    if (rejected && !rejected.ok) expect(rejected.error.code).toBe("INVITE_INVALID");
    expect(mockInsertValues).toHaveBeenCalledTimes(2);
  });

  it("creates creator profile and membership inside the claim transaction", async () => {
    const invite = makeInvite();
    const {
      acceptInvite,
      mockTransaction,
      mockInsert,
      mockInsertValues,
      mockUpdateSetWhere,
      mockLogger,
    } = await setupModule({ existingInvite: invite });

    const result = await acceptInvite("raw-token", "user-1");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.type).toBe("creator_owner");
      expect(typeof result.value.creatorId).toBe("string");
      expect(mockLogger.info).toHaveBeenCalledWith(
        {
          event: "invite_accepted",
          actorId: "user-1",
          inviteId: "inv-1",
          inviteType: "creator_owner",
          creatorId: result.value.creatorId,
          role: "owner",
        },
        "Invite accepted",
      );
    }
    expect(mockTransaction).toHaveBeenCalledOnce();
    expect(mockInsert).toHaveBeenCalledTimes(2);
    expect(mockInsertValues).toHaveBeenCalledTimes(2);
    expect(mockUpdateSetWhere).toHaveBeenCalledOnce();
  });

  it("adds a team member idempotently after winning the conditional claim", async () => {
    const invite = makeInvite({
      id: "inv-2",
      type: "team_member",
      email: "member@example.com",
      payload: { creatorId: "creator-1", role: "editor" },
    });
    const { acceptInvite, mockInsert, mockOnConflictDoNothing, mockLogger } = await setupModule({
      existingInvite: invite,
      existingUser: { email: "member@example.com" },
    });

    const result = await acceptInvite("raw-token", "user-2");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({ type: "team_member", creatorId: "creator-1" });
    }
    expect(mockInsert).toHaveBeenCalledOnce();
    expect(mockOnConflictDoNothing).toHaveBeenCalledOnce();
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "invite_accepted",
        actorId: "user-2",
        inviteId: "inv-2",
        inviteType: "team_member",
        creatorId: "creator-1",
        role: "editor",
      },
      "Invite accepted",
    );
  });
});
