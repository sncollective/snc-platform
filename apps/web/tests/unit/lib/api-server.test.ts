import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockGetRequestHeader = vi.fn();
const mockLoggerWarn = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeader: mockGetRequestHeader,
}));

// The handlers warn through the SSR logger on a failed fetch. It is stubbed rather than built:
// these tests replace `globalThis.process`, which pino reads when it is first constructed.
vi.mock("../../../src/lib/logger.js", () => ({
  getSsrLogger: () => ({ warn: mockLoggerWarn }),
}));

// createServerFn is a chained builder. fetchApiServer uses
// createServerFn().validator().handler(fn), while fetchAuthStateServer
// uses createServerFn().handler(fn). We distinguish them structurally:
// the one that calls validator before handler is fetchApiServer.
const capturedHandlers: Record<string, (...args: unknown[]) => Promise<unknown>> = {};

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const obj = {
      validator: () => ({
        handler: (fn: (...args: unknown[]) => Promise<unknown>) => {
          capturedHandlers.fetchApiServer = fn;
          return fn;
        },
      }),
      handler: (fn: (...args: unknown[]) => Promise<unknown>) => {
        capturedHandlers.fetchAuthStateServer = fn;
        return fn;
      },
    };
    return obj;
  },
}));

// Must import after mocks are set up
const { fetchApiServer: _, fetchAuthStateServer: __ } = await import(
  "../../../src/lib/api-server.js"
);

describe("fetchApiServer", () => {
  const originalProcess = (globalThis as Record<string, unknown>).process;

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    (globalThis as Record<string, unknown>).process = {
      env: { API_INTERNAL_URL: "http://api:3000" },
    };
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).process = originalProcess;
  });

  it("forwards cookie header from incoming request", async () => {
    mockGetRequestHeader.mockReturnValue("better-auth.session_token=abc123");
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    await capturedHandlers.fetchApiServer!({ data: "/api/content/1" });

    expect(mockFetch).toHaveBeenCalledWith("http://api:3000/api/content/1", {
      headers: { cookie: "better-auth.session_token=abc123" },
    });
  });

  it("sends empty headers when no cookie is present", async () => {
    mockGetRequestHeader.mockReturnValue(undefined);
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    await capturedHandlers.fetchApiServer!({ data: "/api/content/1" });

    expect(mockFetch).toHaveBeenCalledWith("http://api:3000/api/content/1", {
      headers: {},
    });
  });

  it("sends empty headers when getRequestHeader throws", async () => {
    mockGetRequestHeader.mockImplementation(() => {
      throw new Error("No request context");
    });
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    await capturedHandlers.fetchApiServer!({ data: "/api/content/1" });

    expect(mockFetch).toHaveBeenCalledWith("http://api:3000/api/content/1", {
      headers: {},
    });
  });

  it.each([
    "@attacker.com/x",
    "//attacker.com/x",
    "http://evil/x",
    "/../health",
    "/api/content/../me",
    "/api/content/%2e%2e/me",
    "/api/tusd",
    "/api/tusd/hooks",
    "/api/./tusd/hooks",
    "/api//tusd/hooks",
    "/api/tusd%2fhooks",
    "/api/streaming/callbacks",
    "/api/streaming/callbacks/srs",
    "/api//streaming/callbacks/on-publish",
    "/api/test-control",
    "/api/test-control/seed",
    "/api//test-control/status",
    "/api/content\\@attacker.com",
  ])("rejects unsafe endpoint %s without making a request", async (endpoint) => {
    const mockFetch = vi.mocked(globalThis.fetch);

    await expect(
      capturedHandlers.fetchApiServer!({ data: endpoint }),
    ).rejects.toMatchObject({
      name: "ApiServerError",
      statusCode: 400,
      code: "INVALID_API_ENDPOINT",
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("throws on non-ok response with error message", async () => {
    mockGetRequestHeader.mockReturnValue(undefined);
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "Not Found" } }),
        { status: 404, statusText: "Not Found" },
      ),
    );

    await expect(
      capturedHandlers.fetchApiServer!({ data: "/api/content/missing" }),
    ).rejects.toMatchObject({ message: "Not Found", statusCode: 404 });

    expect(mockLoggerWarn).toHaveBeenCalledWith(
      { endpoint: "/api/content/missing", statusCode: 404, error: "Not Found" },
      "SSR API fetch failed",
    );
  });
});

describe("fetchAuthStateServer", () => {
  const originalProcess = (globalThis as Record<string, unknown>).process;

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    (globalThis as Record<string, unknown>).process = {
      env: { API_INTERNAL_URL: "http://api:3000" },
    };
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).process = originalProcess;
  });

  it("forwards cookie to /api/me", async () => {
    mockGetRequestHeader.mockReturnValue("better-auth.session_token=abc123");
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ user: { id: "u1" }, roles: ["stakeholder"] }),
        { status: 200 },
      ),
    );

    await capturedHandlers.fetchAuthStateServer!();

    expect(mockFetch).toHaveBeenCalledWith("http://api:3000/api/me", {
      headers: { cookie: "better-auth.session_token=abc123" },
    });
  });

  it("returns user, roles, isPatron and Founder status on success", async () => {
    mockGetRequestHeader.mockReturnValue("session=xyz");
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "u1" },
          roles: ["stakeholder"],
          isPatron: true,
          isFounder: true,
          founderSince: "2026-12-01T12:00:00.000Z",
          adminMfaRequired: true,
        }),
        { status: 200 },
      ),
    );

    const result = await capturedHandlers.fetchAuthStateServer!();

    expect(result).toEqual({
      user: { id: "u1" },
      roles: ["stakeholder"],
      isPatron: true,
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
      adminMfaRequired: true,
    });
  });

  it("reads Founder status only from a literal true and a string founderSince", async () => {
    mockGetRequestHeader.mockReturnValue("session=xyz");
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
        user: { id: "u1" },
        roles: [],
        isFounder: "yes",
        founderSince: 42,
        adminMfaRequired: "yes",
      }),
        { status: 200 },
      ),
    );

    const result = (await capturedHandlers.fetchAuthStateServer!()) as {
      isFounder: boolean;
      founderSince: string | null;
      adminMfaRequired: boolean;
    };

    expect(result.isFounder).toBe(false);
    expect(result.founderSince).toBeNull();
    expect(result.adminMfaRequired).toBe(false);
  });

  it("returns the guest state on non-OK response", async () => {
    mockGetRequestHeader.mockReturnValue(undefined);
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response("Unauthorized", { status: 401 }),
    );

    const result = await capturedHandlers.fetchAuthStateServer!();

    expect(result).toEqual({
      user: null,
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
      adminMfaRequired: false,
    });
  });

  it("returns the guest state on fetch error", async () => {
    mockGetRequestHeader.mockReturnValue(undefined);
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockRejectedValue(new Error("ECONNREFUSED"));

    const result = await capturedHandlers.fetchAuthStateServer!();

    expect(result).toEqual({
      user: null,
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
      adminMfaRequired: false,
    });
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      { error: "ECONNREFUSED" },
      "SSR auth state fetch failed — network error",
    );
  });

  it("returns user and roles when getRequestHeader throws (fetches without cookie)", async () => {
    mockGetRequestHeader.mockImplementation(() => {
      throw new Error("No request context");
    });
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ user: { id: "u1" }, roles: [], isPatron: false }),
        { status: 200 },
      ),
    );

    const result = await capturedHandlers.fetchAuthStateServer!();

    // Still succeeds — getRequestHeader error is caught, fetch proceeds without cookie
    expect(result).toEqual({
      user: { id: "u1" },
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
      adminMfaRequired: false,
    });
  });
});
