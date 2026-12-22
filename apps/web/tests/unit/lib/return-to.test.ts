import { describe, it, expect } from "vitest";

import {
  buildLoginRedirect,
  getValidReturnTo,
  parseReturnToTarget,
} from "../../../src/lib/return-to.js";

describe("buildLoginRedirect", () => {
  it("includes returnTo for non-trivial paths", () => {
    expect(buildLoginRedirect("/dashboard")).toEqual({
      to: "/login",
      search: { returnTo: "/dashboard" },
    });
  });

  it("includes returnTo for nested paths", () => {
    expect(buildLoginRedirect("/settings/subscriptions")).toEqual({
      to: "/login",
      search: { returnTo: "/settings/subscriptions" },
    });
  });

  it("skips returnTo for /", () => {
    expect(buildLoginRedirect("/")).toEqual({ to: "/login" });
  });

  it("skips returnTo for /login", () => {
    expect(buildLoginRedirect("/login")).toEqual({ to: "/login" });
  });

  it("skips returnTo for /register", () => {
    expect(buildLoginRedirect("/register")).toEqual({ to: "/login" });
  });
});

describe("getValidReturnTo", () => {
  it("returns the path for a valid relative path", () => {
    expect(getValidReturnTo("/dashboard")).toBe("/dashboard");
  });

  it("returns /feed for undefined", () => {
    expect(getValidReturnTo(undefined)).toBe("/feed");
  });

  it("returns /feed for empty string", () => {
    expect(getValidReturnTo("")).toBe("/feed");
  });

  it("returns /feed for non-string values", () => {
    expect(getValidReturnTo(42)).toBe("/feed");
    expect(getValidReturnTo(null)).toBe("/feed");
  });

  it("rejects protocol-relative URLs (open redirect)", () => {
    expect(getValidReturnTo("//evil.com")).toBe("/feed");
  });

  it("rejects absolute URLs with protocol", () => {
    expect(getValidReturnTo("https://evil.com")).toBe("/feed");
  });

  it("rejects paths containing ://", () => {
    expect(getValidReturnTo("/foo://bar")).toBe("/feed");
  });

  it("rejects paths not starting with /", () => {
    expect(getValidReturnTo("dashboard")).toBe("/feed");
  });

  it("allows paths with query params", () => {
    expect(getValidReturnTo("/search?q=test")).toBe("/search?q=test");
  });

  it("allows paths with hash fragments", () => {
    expect(getValidReturnTo("/page#section")).toBe("/page#section");
  });

  it("rejects backslashes (protocol-relative URL in disguise)", () => {
    expect(getValidReturnTo("/\\evil.com")).toBe("/feed");
    expect(getValidReturnTo("/foo\\bar")).toBe("/feed");
  });

  it("rejects ASCII control characters a URL parser would strip", () => {
    expect(getValidReturnTo("/\t/evil.com")).toBe("/feed");
    expect(getValidReturnTo("/\n//evil.com")).toBe("/feed");
    expect(getValidReturnTo("/feed\u0000")).toBe("/feed");
    expect(getValidReturnTo("/feed\u007f")).toBe("/feed");
  });

  it("still accepts a path that merely contains a colon or dot segment", () => {
    expect(getValidReturnTo("/content/a:b")).toBe("/content/a:b");
    expect(getValidReturnTo("/creators/user-1")).toBe("/creators/user-1");
  });
});

describe("parseReturnToTarget", () => {
  it("splits a path with a query string into a router target that keeps the query", () => {
    expect(parseReturnToTarget("/checkout/success?kind=founder&session_id=cs_123")).toEqual({
      to: "/checkout/success",
      search: { kind: "founder", session_id: "cs_123" },
    });
  });

  it("returns a bare path without a search key", () => {
    expect(parseReturnToTarget("/pricing")).toEqual({ to: "/pricing" });
    expect("search" in parseReturnToTarget("/pricing")).toBe(false);
  });

  it("keeps a hash fragment", () => {
    expect(parseReturnToTarget("/page#section")).toEqual({ to: "/page", hash: "section" });
  });

  it("resolves invalid and missing input to the /feed fallback", () => {
    expect(parseReturnToTarget(undefined)).toEqual({ to: "/feed" });
    expect(parseReturnToTarget("//evil.com")).toEqual({ to: "/feed" });
    expect(parseReturnToTarget("/\\evil.com")).toEqual({ to: "/feed" });
  });

  it("refuses a dot-segment path that the URL parser normalises into a protocol-relative host", () => {
    // `/.//evil.com` passes the raw-string checks but resolves to the pathname `//evil.com`.
    expect(parseReturnToTarget("/.//evil.com")).toEqual({ to: "/feed" });
    expect(parseReturnToTarget("/a/..//evil.com?x=1")).toEqual({ to: "/feed" });
  });

  it("normalises dot segments rather than passing them through", () => {
    expect(parseReturnToTarget("/a/../pricing?x=1")).toEqual({
      to: "/pricing",
      search: { x: "1" },
    });
  });
});
