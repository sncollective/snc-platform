import { describe, expect, it } from "vitest";

import { validateUpload } from "../../src/services/upload-completion.js";

describe("validateUpload", () => {
  it.each([
    "text/vtt",
    "text/vtt; charset=utf-8",
    "text/vtt; charset=UTF-8",
  ])("accepts valid UTF-8 WebVTT MIME '%s' for content-captions", (mime) => {
    expect(() => validateUpload("content-captions", mime, 7, "video")).not.toThrow();
  });

  it.each([
    "text/vtt;",
    "text/vtt; charset=iso-8859-1",
    "text/vtt; foo=bar",
    "text/vtt; charset=utf-8; extra=1",
    "text/vtt; \r\nX-Injected: 1",
    "text/vtt;\r\ncharset=utf-8",
    "text/vtt;\ncharset=utf-8",
    "text/vtt;\rcharset=utf-8",
    "text/vtt;\fcharset=utf-8",
    "text/vtt;\u000bcharset=utf-8",
    "text/vtt;\u00a0charset=utf-8",
    " text/vtt ",
    "text/vtt; charset=utf-8 ",
  ])("rejects malformed, control-char, or non-UTF-8 caption MIME '%s'", (mime) => {
    expect(() => validateUpload("content-captions", mime, 7, "video")).toThrow("Invalid MIME type");
  });

  it.each([
    ["content-media", "video/mp4; charset=utf-8", "video"] as const,
    ["content-media", "video/mp4; \r\nX-Injected: 1", "video"] as const,
    ["content-thumbnail", "image/png; foo=bar", undefined] as const,
    ["creator-avatar", "  image/png  ", undefined] as const,
  ])("rejects parameterized or untrimmed non-caption MIME (%s, '%s')", (purpose, mime, contentType) => {
    expect(() => validateUpload(purpose, mime, 7, contentType)).toThrow("Invalid MIME type");
  });
});
