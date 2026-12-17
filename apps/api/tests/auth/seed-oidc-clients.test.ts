import { createHash } from "node:crypto";
import { describe, it, expect, vi, afterEach } from "vitest";

// ── Mock DB Chains ──

const mockOnConflictDoUpdate = vi.fn();
const mockValues = vi.fn();
const mockInsert = vi.fn();

const mockDb = { insert: mockInsert };

// ── Setup ──

const setupSeedOidcClients = async (
  seafileClientId: string | undefined,
  seafileClientSecret: string | undefined,
) => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));

  vi.doMock("../../src/db/schema/oidc.schema.js", () => ({
    oauthClients: {
      clientId: {},
    },
  }));

  vi.doMock("../../src/config.js", () => ({
    config: {
      SEAFILE_OIDC_CLIENT_ID: seafileClientId,
      SEAFILE_OIDC_CLIENT_SECRET: seafileClientSecret,
    },
  }));

  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  }));

  return await import("../../src/auth/seed-oidc-clients.js");
};

// ── Tests ──

describe("seedOidcClients", () => {
  afterEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it("returns early without DB access when SEAFILE_OIDC_CLIENT_ID is not configured", async () => {
    const { seedOidcClients } = await setupSeedOidcClients(undefined, undefined);
    await seedOidcClients();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("returns early without DB access when SEAFILE_OIDC_CLIENT_SECRET is not configured", async () => {
    const { seedOidcClients } = await setupSeedOidcClients(
      "seafile-client-id",
      undefined,
    );
    await seedOidcClients();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("inserts or upserts the Seafile OIDC client with hashed secret, optional PKCE, and skipConsent", async () => {
    mockInsert.mockReturnValue({ values: mockValues });
    mockValues.mockReturnValue({ onConflictDoUpdate: mockOnConflictDoUpdate });
    mockOnConflictDoUpdate.mockResolvedValue(undefined);

    const rawSecret = "seafile-client-secret";
    const expectedHash = createHash("sha256").update(rawSecret).digest("base64url");

    const { seedOidcClients } = await setupSeedOidcClients(
      "seafile-client-id",
      rawSecret,
    );

    await seedOidcClients();

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockValues).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "seafile-client-id",
        clientSecret: expectedHash,
        name: "Seafile",
        redirectUris: ["https://files.s-nc.org/oauth/callback/"],
        applicationType: "web",
        disabled: false,
        skipConsent: true,
        requirePKCE: false,
      }),
    );
    expect(mockOnConflictDoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        set: expect.objectContaining({
          clientSecret: expectedHash,
          skipConsent: true,
          requirePKCE: false,
        }),
      }),
    );
  });
});
