import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  CREATORS_VIEW_MODE_COOKIE,
  parseCreatorsViewModeCookie,
  serializeCreatorsViewModeCookie,
  type CreatorsViewMode,
} from "../../../src/lib/creators-view-mode.js";

const { mockGetRequestHeader, captured } = vi.hoisted(() => ({
  mockGetRequestHeader: vi.fn(),
  captured: { handler: undefined as undefined | (() => Promise<CreatorsViewMode>) },
}));

vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeader: mockGetRequestHeader,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    handler: (handler: () => Promise<CreatorsViewMode>) => {
      captured.handler = handler;
      return handler;
    },
  }),
}));

await import("../../../src/lib/creators-view-mode-server.js");

describe("parseCreatorsViewModeCookie", () => {
  it.each([
    ["list", `${CREATORS_VIEW_MODE_COOKIE}=list`, "list"],
    ["grid", `${CREATORS_VIEW_MODE_COOKIE}=grid`, "grid"],
    ["a missing header", undefined, "grid"],
    ["an unrelated cookie", "foo=bar", "grid"],
    ["a malformed value", `foo=bar; ${CREATORS_VIEW_MODE_COOKIE}=invalid`, "grid"],
    ["a cookie pair without a value", CREATORS_VIEW_MODE_COOKIE, "grid"],
    ["a prefixed cookie name", `other-${CREATORS_VIEW_MODE_COOKIE}=list`, "grid"],
    ["a suffixed cookie name", `${CREATORS_VIEW_MODE_COOKIE}-other=list`, "grid"],
    ["surrounding whitespace", `foo=bar;  ${CREATORS_VIEW_MODE_COOKIE}=list  ; theme=dark`, "list"],
    ["a multi-cookie header", `session=abc; theme=dark; ${CREATORS_VIEW_MODE_COOKIE}=list`, "list"],
  ] as Array<[string, string | undefined, CreatorsViewMode]>)(
    "resolves %s safely",
    (_label, header, expected) => {
      expect(parseCreatorsViewModeCookie(header)).toBe(expected);
    },
  );
});

describe("serializeCreatorsViewModeCookie", () => {
  it.each(["grid", "list"] as const)(
    "serializes %s as a persistent site-wide lax cookie",
    (mode) => {
      expect(serializeCreatorsViewModeCookie(mode)).toBe(
        `${CREATORS_VIEW_MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`,
      );
    },
  );
});

describe("getCreatorsViewModeServer", () => {
  beforeEach(() => {
    mockGetRequestHeader.mockReset();
  });

  it("reads the view mode from the incoming request cookie", async () => {
    mockGetRequestHeader.mockReturnValue(
      `session=abc; ${CREATORS_VIEW_MODE_COOKIE}=list`,
    );

    await expect(captured.handler?.()).resolves.toBe("list");
    expect(mockGetRequestHeader).toHaveBeenCalledWith("cookie");
  });

  it("defaults to grid when the request has no view-mode cookie", async () => {
    mockGetRequestHeader.mockReturnValue(undefined);

    await expect(captured.handler?.()).resolves.toBe("grid");
  });

  it("defaults to grid outside a request context", async () => {
    mockGetRequestHeader.mockImplementation(() => {
      throw new Error("No request context");
    });

    await expect(captured.handler?.()).resolves.toBe("grid");
  });
});
