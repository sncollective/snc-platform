import { readdirSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { createRequire } from "node:module";

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LOG_REDACTION_CENSOR, LOG_REDACTION_PATHS } from "@snc/shared/logging-constants";

// ── Hoisted Mocks ──

const mockPino = vi.hoisted(() => vi.fn());

vi.mock("pino", () => ({ default: mockPino }));

// ── Helpers ──

const LOGGER_MODULE = "../../../src/lib/logger.js";

/** `LOG_LEVEL` is stubbed so the options under test do not depend on the developer's shell. */
const PLAIN_OPTIONS = {
  level: "debug",
  name: "web-ssr",
  redact: { paths: [...LOG_REDACTION_PATHS], censor: LOG_REDACTION_CENSOR },
};

const PRETTY_OPTIONS = { colorize: true, translateTime: "SYS:standard", ignore: "hostname,pid" };

/** The options `pino` was constructed with, per call. */
function pinoOptions(): Record<string, unknown>[] {
  return mockPino.mock.calls.map(([options]) => options as Record<string, unknown>);
}

/** Imports `logger.ts` from the reset module registry, so each test builds its own logger. */
async function freshSsrLogger(): Promise<() => unknown> {
  const { getSsrLogger } = await import(LOGGER_MODULE);
  return getSsrLogger;
}

// ── Tests ──

describe("SSR logger construction", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("LOG_LEVEL", "debug");
    mockPino.mockReset().mockImplementation(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds nothing at import time: the module is side-effect free so the client bundle can drop it", async () => {
    await import(LOGGER_MODULE);

    expect(mockPino).not.toHaveBeenCalled();
  });

  it("builds one pino logger on first use and reuses it", async () => {
    const getSsrLogger = await freshSsrLogger();

    const first = getSsrLogger();
    const second = getSsrLogger();

    expect(mockPino).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
    expect(typeof (first as { warn: unknown }).warn).toBe("function");
  });

  it("attaches pino-pretty in development by the absolute path resolved from the module, never by bare name", async () => {
    vi.stubEnv("NODE_ENV", "development");
    // What the module must hand pino: the package as resolved beside the module's own file.
    const besideLogger = createRequire(new URL(LOGGER_MODULE, import.meta.url).href);
    const expected = besideLogger.resolve("pino-pretty");
    expect(isAbsolute(expected)).toBe(true);

    const getSsrLogger = await freshSsrLogger();
    const logger = getSsrLogger();

    expect(pinoOptions()).toEqual([{ ...PLAIN_OPTIONS, transport: { target: expected, options: PRETTY_OPTIONS } }]);
    expect(typeof (logger as { warn: unknown }).warn).toBe("function");
  });

  it("uses plain JSON when an injected destination is supplied in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createSsrLogger } = await import(LOGGER_MODULE);
    const destination = { write: vi.fn() };

    createSsrLogger(destination);

    expect(mockPino).toHaveBeenCalledWith(PLAIN_OPTIONS, destination);
    expect(mockPino).toHaveBeenCalledTimes(1);
  });

  it("falls back to the plain JSON logger when the pretty transport cannot be built, and keeps that logger", async () => {
    vi.stubEnv("NODE_ENV", "development");
    // What pino throws when it cannot load a transport target. An unresolvable `pino-pretty`
    // throws from the resolve inside the same try, so both failures share this fallback.
    mockPino.mockImplementationOnce(() => {
      throw new Error('unable to determine transport target for "pino-pretty"');
    });

    const getSsrLogger = await freshSsrLogger();
    const logger = getSsrLogger();

    expect(pinoOptions()).toHaveLength(2);
    expect(pinoOptions()[1]).toEqual(PLAIN_OPTIONS);
    expect(typeof (logger as { warn: unknown }).warn).toBe("function");

    getSsrLogger();
    expect(mockPino).toHaveBeenCalledTimes(2);
  });

  it.each(["production", "test"])("attaches no transport outside development (NODE_ENV=%s)", async (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv);

    const getSsrLogger = await freshSsrLogger();
    const logger = getSsrLogger();

    expect(pinoOptions()).toEqual([PLAIN_OPTIONS]);
    expect(typeof (logger as { warn: unknown }).warn).toBe("function");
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

  // `node:module` is listed with pino: the client build has no use for either, and keeping them
  // in this one module is what lets the bundler drop both wherever no server-only code lands.
  it("imports pino and node:module nowhere except the logger module itself", () => {
    const importers = [...sourceFiles(SOURCE_DIR)]
      .filter((file) => /from\s+["'](?:pino|node:module)["']/.test(readFileSync(file, "utf8")))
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
