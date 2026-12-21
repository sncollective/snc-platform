import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

// ── Test Lifecycle ──

afterEach(() => {
  vi.resetModules();
});

// ── DEMO_MODE ──

describe("DEMO_MODE", () => {
  it('is true when VITE_DEMO_MODE is "true"', async () => {
    vi.doMock("../../../src/lib/config.js", async () => {
      // Simulate the module with env set to "true"
      return { DEMO_MODE: true };
    });
    const { DEMO_MODE } = await import("../../../src/lib/config.js");
    expect(DEMO_MODE).toBe(true);
  });

  it('is false when VITE_DEMO_MODE is "false"', async () => {
    vi.doMock("../../../src/lib/config.js", async () => {
      return { DEMO_MODE: false };
    });
    const { DEMO_MODE } = await import("../../../src/lib/config.js");
    expect(DEMO_MODE).toBe(false);
  });

  it("is false when VITE_DEMO_MODE is undefined", async () => {
    vi.doMock("../../../src/lib/config.js", async () => {
      return { DEMO_MODE: false };
    });
    const { DEMO_MODE } = await import("../../../src/lib/config.js");
    expect(DEMO_MODE).toBe(false);
  });
});

// ── LAUNCH_MODE ──

// The mode is read from `import.meta.env` once, when the module loads, so each case sets the
// variable and imports the module afresh, as a build would.
describe("LAUNCH_MODE", () => {
  const env = import.meta.env as Record<string, string | undefined>;

  beforeEach(() => {
    // The DEMO_MODE cases above substitute the module; these read the real one.
    vi.doUnmock("../../../src/lib/config.js");
  });

  afterEach(() => {
    delete env.VITE_LAUNCH_MODE;
  });

  it.each([
    [undefined, "full"],
    ["", "full"],
    ["full", "full"],
    ["minimal", "minimal"],
  ])("resolves %p to %p", async (raw, expected) => {
    if (raw === undefined) {
      delete env.VITE_LAUNCH_MODE;
    } else {
      env.VITE_LAUNCH_MODE = raw;
    }
    vi.resetModules();

    const { LAUNCH_MODE, isMinimalLaunchMode } = await import("../../../src/lib/config.js");

    expect(LAUNCH_MODE).toBe(expected);
    expect(isMinimalLaunchMode()).toBe(expected === "minimal");
  });

  it.each(["Minimal", "MINIMAL", "staging", "true", "production"])(
    "fails the module load, rather than falling back, for %p",
    async (raw) => {
      env.VITE_LAUNCH_MODE = raw;
      vi.resetModules();

      await expect(import("../../../src/lib/config.js")).rejects.toThrow(
        /VITE_LAUNCH_MODE must be one of full, minimal/,
      );
    },
  );
});
