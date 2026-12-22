import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Hoisted Mocks ──

const mockPino = vi.hoisted(() => vi.fn(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })));

vi.mock("pino", () => ({ default: mockPino }));

// ── Tests ──

describe("getSsrLogger", () => {
  beforeEach(() => {
    vi.resetModules();
    mockPino.mockClear();
  });

  it("builds nothing at import time: the module is side-effect free so the client bundle can drop it", async () => {
    await import("../../../src/lib/logger.js");

    expect(mockPino).not.toHaveBeenCalled();
  });

  it("builds one pino logger on first use and reuses it", async () => {
    const { getSsrLogger: fresh } = await import("../../../src/lib/logger.js");

    const first = fresh();
    const second = fresh();

    expect(mockPino).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
    expect(typeof first.warn).toBe("function");
  });
});

describe("pino stays server-only", () => {
  const SOURCE_DIR = resolve(import.meta.dirname, "../../../src");

  /** The only modules allowed to import `./logger.js`: server-function bodies and the server branch of an isomorphic function. */
  const LOGGER_HOMES = new Set(["lib/api-server.ts", "lib/loader-logger.ts"]);

  function* sourceFiles(dir: string): Generator<string> {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) yield* sourceFiles(path);
      else if (/\.(ts|tsx)$/.test(entry)) yield path;
    }
  }

  it("only the server-function and isomorphic-logger modules import the pino logger", () => {
    const importers = [...sourceFiles(SOURCE_DIR)]
      .filter((file) => /from\s+["'][^"']*\/logger\.js["']/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SOURCE_DIR, file));

    expect(importers.sort()).toEqual([...LOGGER_HOMES].sort());
  });

  it("imports pino nowhere except the logger module itself", () => {
    const importers = [...sourceFiles(SOURCE_DIR)]
      .filter((file) => /from\s+["']pino["']/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SOURCE_DIR, file));

    expect(importers).toEqual(["lib/logger.ts"]);
  });

  // `getSsrLogger` keeps `logger.ts` free of import-time work; a top-level `pino(...)` call here
  // would make the module side-effectful again and drag pino into every chunk that names it.
  it("logger.ts constructs pino lazily, never at the top level", () => {
    const source = readFileSync(resolve(SOURCE_DIR, "lib/logger.ts"), "utf8");
    const topLevelInit = /^export const \w+\s*=\s*pino\(/m;

    expect(topLevelInit.test(source)).toBe(false);
    expect(source).toMatch(/export function getSsrLogger\(\)/);
  });
});
