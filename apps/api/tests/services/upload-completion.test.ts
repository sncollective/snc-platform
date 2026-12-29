import { describe, expect, it } from "vitest";

import { validateUpload } from "../../src/services/upload-completion.js";

describe("validateUpload", () => {
  it("accepts a WebVTT charset parameter before validating caption bytes", () => {
    expect(() => validateUpload(
      "content-captions",
      "text/vtt; charset=utf-8",
      7,
      "video",
    )).not.toThrow();
  });
});
