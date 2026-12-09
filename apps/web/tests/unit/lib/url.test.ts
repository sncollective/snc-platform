import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import { getCurrentPathname, getOidcAuthorizeUrl } from "../../../src/lib/url.js";

describe("getCurrentPathname", () => {
  it("returns the browser's pathname", () => {
    const { href } = window.location;
    window.history.replaceState({}, "", "/creators/maya/watch/1");
    expect(getCurrentPathname()).toBe("/creators/maya/watch/1");
    window.history.replaceState({}, "", href);
  });

  it("returns an empty string when there is no window", () => {
    vi.stubGlobal("window", undefined);
    expect(getCurrentPathname()).toBe("");
  });
});

describe("getOidcAuthorizeUrl", () => {
  const originalWindow = globalThis.window;
  let locationBackup: Location;

  beforeEach(() => {
    locationBackup = window.location;
  });

  afterEach(() => {
    Object.defineProperty(window, "location", {
      value: locationBackup,
      writable: true,
    });
  });

  function setSearch(search: string) {
    Object.defineProperty(window, "location", {
      value: { ...locationBackup, search },
      writable: true,
    });
  }

  /** Query of the returned authorize URL; empty when no OIDC flow is detected. */
  function authorizeParams(): URLSearchParams {
    return new URLSearchParams(getOidcAuthorizeUrl()?.split("?")[1] ?? "");
  }

  it("returns null when no OIDC params are present", () => {
    setSearch("");
    expect(getOidcAuthorizeUrl()).toBeNull();
  });

  it("returns null when only client_id is present", () => {
    setSearch("?client_id=seafile");
    expect(getOidcAuthorizeUrl()).toBeNull();
  });

  it("returns null when only redirect_uri is present", () => {
    setSearch("?redirect_uri=http://localhost/callback");
    expect(getOidcAuthorizeUrl()).toBeNull();
  });

  it("returns authorize URL when client_id and redirect_uri are present", () => {
    setSearch("?client_id=seafile&redirect_uri=http://localhost/callback");
    const result = getOidcAuthorizeUrl();
    expect(result).toBe(
      "/api/auth/oauth2/authorize?client_id=seafile&redirect_uri=http%3A%2F%2Flocalhost%2Fcallback",
    );
  });

  it("forwards the authorization request's state and scope", () => {
    setSearch(
      "?client_id=seafile&redirect_uri=http://localhost/callback&state=abc123&scope=openid+profile",
    );
    const result = getOidcAuthorizeUrl();
    expect(result).toContain("client_id=seafile");
    expect(result).toContain("state=abc123");
    expect(result).toContain("scope=openid");
    expect(result).toMatch(/^\/api\/auth\/oauth2\/authorize\?/);
  });

  it("forwards every parameter the authorize endpoint reads, and only those", () => {
    setSearch(
      "?client_id=seafile&redirect_uri=http://localhost/callback&response_type=code&scope=openid" +
        "&state=abc123&nonce=n-1&code_challenge=ccc&code_challenge_method=S256&prompt=consent&max_age=3600",
    );
    const params = authorizeParams();
    expect([...params.keys()]).toEqual([
      "client_id",
      "redirect_uri",
      "response_type",
      "scope",
      "state",
      "nonce",
      "code_challenge",
      "code_challenge_method",
      "prompt",
      "max_age",
    ]);
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(params.get("max_age")).toBe("3600");
  });

  it("drops parameters that are not part of an authorization request", () => {
    setSearch(
      "?client_id=seafile&redirect_uri=http://localhost/callback&error=access_denied&callbackURL=https://evil.example",
    );
    const result = getOidcAuthorizeUrl();
    expect(result).toContain("client_id=seafile");
    expect(result).not.toContain("error=");
    expect(result).not.toContain("callbackURL");
    expect(result).not.toContain("evil.example");
  });

  it("forwards only the first value of a repeated parameter", () => {
    setSearch(
      "?client_id=seafile&client_id=other&redirect_uri=http://localhost/callback",
    );
    expect(authorizeParams().getAll("client_id")).toEqual(["seafile"]);
  });

  it("drops a parameter whose value is longer than 2048 characters", () => {
    setSearch(
      `?client_id=seafile&redirect_uri=http://localhost/callback&state=${"a".repeat(2049)}`,
    );
    expect(authorizeParams().has("state")).toBe(false);
    expect(authorizeParams().get("client_id")).toBe("seafile");
  });

  it("accepts a parameter value of exactly 2048 characters", () => {
    setSearch(
      `?client_id=seafile&redirect_uri=http://localhost/callback&state=${"a".repeat(2048)}`,
    );
    expect(authorizeParams().get("state")).toHaveLength(2048);
  });

  it("returns null when a required parameter is longer than 2048 characters", () => {
    setSearch(
      `?client_id=seafile&redirect_uri=${"http://localhost/".padEnd(2049, "a")}`,
    );
    expect(getOidcAuthorizeUrl()).toBeNull();
  });

  it("returns null during SSR (window undefined)", () => {
    // Temporarily remove window
    const win = globalThis.window;
    // @ts-expect-error — testing SSR condition
    delete globalThis.window;
    try {
      expect(getOidcAuthorizeUrl()).toBeNull();
    } finally {
      globalThis.window = win;
    }
  });
});
