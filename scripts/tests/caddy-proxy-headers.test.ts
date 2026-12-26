import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPO_ROOT = join(import.meta.dir, "..", "..");

const PRODUCTION_PATH = join(REPO_ROOT, "deploy", "Caddyfile.prod.example");
const DEVELOPMENT_PATH = join(REPO_ROOT, "Caddyfile.dev");
const production = readFileSync(PRODUCTION_PATH, "utf8");
const development = readFileSync(DEVELOPMENT_PATH, "utf8");

// ── Caddyfile reading helpers ──

/** Leading-whitespace width of a line: Caddyfile nesting is one indent level per block. */
function indentOf(line: string): number {
  return line.match(/^\s*/)![0].length;
}

/** Body of the block opened at `lines[start]`, up to the `}` back at that indentation. */
function bodyFrom(lines: string[], start: number): string {
  const end = lines.findIndex(
    (line, index) => index > start && line.trim() === "}" && indentOf(line) === indentOf(lines[start]!),
  );
  if (end < 0) throw new Error(`Block opened at line ${start + 1} is never closed`);
  return lines.slice(start + 1, end).join("\n");
}

/** Bodies of every block whose opening line satisfies `opens`, in file order. */
function blocks(source: string, opens: (line: string) => boolean): string[] {
  const lines = source.split("\n");
  return lines
    .flatMap((line, index) => (opens(line) ? [bodyFrom(lines, index)] : []));
}

/** Body of the top-level site block for `address` (`s-nc.org`, `:3080`, …). */
function siteBlock(source: string, address: string): string {
  const sites = blocks(source, (line) => line === `${address} {`);
  if (sites.length !== 1) throw new Error(`Expected exactly one ${address} site block`);
  return sites[0]!;
}

/** Bodies of every `handle <matcher> { … }` block in `source`, in file order. */
function handleBlocks(source: string, matcher: string): string[] {
  const escaped = matcher.replaceAll("*", "\\*");
  return blocks(source, (line) => new RegExp(`^\\s*handle ${escaped} \\{\\s*$`).test(line));
}

/**
 * Assert that a `handle /api/*` body proxies through a `reverse_proxy … { … }`
 * block that overwrites both client-IP headers with the peer Caddy observed.
 */
function expectCanonicalClientIpHeaders(handleBody: string): void {
  const proxies = blocks(handleBody, (line) => /^\s*reverse_proxy \S+ \{\s*$/.test(line));

  expect(proxies).toHaveLength(1);
  expect(proxies[0]).toMatch(/^\s*header_up X-Forwarded-For \{remote_host\}$/m);
  expect(proxies[0]).toMatch(/^\s*header_up X-Real-IP \{remote_host\}$/m);
}

/** Comment prose of a Caddyfile: leading `#` markers dropped, line wraps joined to single spaces. */
function commentText(source: string): string {
  return source
    .split("\n")
    .filter((line) => /^\s*#/.test(line))
    .map((line) => line.replace(/^\s*#\s?/, ""))
    .join(" ");
}

// ── Static configuration gate ──

describe("client-IP canonicalization behind Caddy", () => {
  it("overwrites both headers from {remote_host} in every production /api/* block", () => {
    for (const site of ["s-nc.org", "s-nc.tv"]) {
      const apiBlocks = handleBlocks(siteBlock(production, site), "/api/*");

      expect(apiBlocks).toHaveLength(1);
      expectCanonicalClientIpHeaders(apiBlocks[0]!);
    }
  });

  it("blocks public access to tusd hook callbacks in every production site", () => {
    for (const site of ["s-nc.org", "s-nc.tv"]) {
      const hookBlocks = handleBlocks(siteBlock(production, site), "/api/tusd/*");

      expect(hookBlocks).toHaveLength(1);
      expect(hookBlocks[0]).toMatch(/^\s*respond 404$/m);
      expect(hookBlocks[0]).not.toContain("reverse_proxy");
    }
  });

  it("overwrites both headers from {remote_host} in both development API blocks", () => {
    for (const address of [":3080", ":3082"]) {
      const apiBlocks = handleBlocks(siteBlock(development, address), "/api/*");

      expect(apiBlocks).toHaveLength(1);
      expectCanonicalClientIpHeaders(apiBlocks[0]!);
    }
  });

  it("requires a private API origin while naming the internal callers that may reach it", () => {
    // The API trusts its forwarding headers; overwriting them only holds for
    // traffic that actually arrives through Caddy.
    const comments = commentText(production);

    expect(comments).toMatch(
      /APP_IP:3000 \(the API origin\) must NOT be reachable from the public internet/,
    );
    expect(comments).toMatch(
      /Only Caddy and explicitly authorized internal machine callers may reach APP_IP:3000/,
    );
    // Headerless internal calls are expected, not a misconfiguration.
    expect(comments).toMatch(/web SSR server/);
  });
});

// ── Caddy binary, when one is installed ──

/** A `caddy` on PATH, or null where it is not installed; the static gate above still runs. */
function findCaddy(): string | null {
  const probe = spawnSync("caddy", ["version"], { encoding: "utf8" });
  return probe.error?.code === "ENOENT" ? null : "caddy";
}

const caddy = findCaddy();

describe("caddy check of the edited Caddyfiles", () => {
  // Caddy touches its certificate cache under the user's data directory even for
  // `validate`; keep that inside throwaway directories.
  const caddyEnv = {
    ...process.env,
    XDG_DATA_HOME: mkdtempSync(join(tmpdir(), "snc-caddy-data-")),
    XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), "snc-caddy-config-")),
  };

  it.skipIf(caddy === null)("accepts both Caddyfiles", () => {
    for (const file of [PRODUCTION_PATH, DEVELOPMENT_PATH]) {
      const result = spawnSync(
        caddy!,
        ["validate", "--adapter", "caddyfile", "--config", file],
        { encoding: "utf8", env: caddyEnv },
      );

      // Only the exit status decides. Caddy 2.6.2 warns on stderr that the
      // X-Forwarded-For directive is "unnecessary"; it stays so the header is
      // overwritten rather than appended to.
      expect(result.status).toBe(0);
    }
  });

  it.skipIf(caddy === null)("finds both Caddyfiles already in canonical format", () => {
    for (const file of [PRODUCTION_PATH, DEVELOPMENT_PATH]) {
      // Without --overwrite, `caddy fmt` prints the formatted file and leaves it alone.
      const result = spawnSync(caddy!, ["fmt", "--", file], { encoding: "utf8", env: caddyEnv });

      expect(result.status).toBe(0);
      expect(result.stdout.toString()).toBe(readFileSync(file, "utf8"));
    }
  });
});
