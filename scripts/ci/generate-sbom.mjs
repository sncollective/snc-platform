#!/usr/bin/env node
/**
 * CycloneDX 1.5 SBOM generator for the S/NC platform.
 *
 * Reads the dependency manifests already locked in the tree — the root
 * `bun.lock` and the workspace `package.json` files it names, nested worker
 * lockfiles, and Python worker manifests — and writes one CycloneDX 1.5 JSON
 * document. No network access and no dependencies: everything it needs is in
 * the repository, so the same tree always produces byte-identical output. A
 * diff between two generated SBOMs is a real dependency change, never a clock.
 *
 * Usage:
 *   node scripts/ci/generate-sbom.mjs [--root DIR] [--out FILE]
 *
 *   --root DIR   repository root to scan (default: this script's repository)
 *   --out FILE   output path, relative to --root, or "-" for stdout
 *                (default: sbom.cdx.json)
 *
 * Set SOURCE_DATE_EPOCH (seconds since the Unix epoch) to stamp
 * `metadata.timestamp`; without it the document carries no timestamp at all,
 * which is what keeps it deterministic.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SPEC_VERSION = "1.5";
const DEFAULT_OUTPUT = "sbom.cdx.json";
/** Directories that never hold a first-party manifest. */
const SKIP_DIRS = new Set(["node_modules", ".venv", "venv", "__pycache__", ".git"]);
/** Lockfile package versions that are links to other places, not registry packages. */
const LINK_PREFIXES = ["workspace:", "link:", "file:"];
/** Property names are namespaced so they never collide with CycloneDX's own. */
const PROP_MANIFEST = "snc:source-manifest";
const PROP_PYTHON_EXTRA = "snc:python-extra";
const PROP_PYTHON_SPECIFIER = "snc:python-specifier";

// ── Bun lockfile ──

/**
 * Parses JSON with trailing commas and comments, the shape of `bun.lock` that
 * `JSON.parse` alone rejects. String contents are copied verbatim, so a comma
 * or comment marker inside an integrity hash survives.
 * @param {string} text
 * @returns {unknown}
 */
export function parseJsonc(text) {
  const src = String(text);
  let out = "";
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"') {
      let end = i + 1;
      while (end < src.length && src[end] !== '"') {
        if (src[end] === "\\") end++;
        end++;
      }
      out += src.slice(i, end + 1);
      i = end + 1;
    } else if (ch === ",") {
      const next = skipBlank(src, i + 1);
      if (src[next] === "}" || src[next] === "]") {
        i = next;
      } else {
        out += ch;
        i++;
      }
    } else if (ch === "/" && src[i + 1] === "/") {
      i = skipBlank(src, i);
    } else if (ch === "/" && src[i + 1] === "*") {
      i = skipBlank(src, i);
    } else {
      out += ch;
      i++;
    }
  }
  return JSON.parse(out);
}

/** Index of the next character that is neither whitespace nor comment. */
function skipBlank(src, from) {
  let i = from;
  while (i < src.length) {
    if (/\s/.test(src[i])) {
      i++;
    } else if (src[i] === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (src[i] === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
    } else {
      return i;
    }
  }
  return i;
}

/**
 * Reads the first-party workspaces and the resolved registry packages out of
 * Bun's text lockfile. `workspace:` entries are links to the workspaces, not
 * packages, so they are skipped here: the workspaces themselves are returned.
 * @param {string} text
 * @returns {{ workspaces: { path: string, name: string, version?: string }[], packages: { name: string, version: string }[] }}
 */
export function parseBunLock(text) {
  const lock = parseJsonc(text);
  if (!isRecord(lock) || !isRecord(lock.packages)) {
    throw new Error("bun.lock: expected a `packages` object");
  }
  const workspaces = Object.entries(isRecord(lock.workspaces) ? lock.workspaces : {})
    .map(([path, meta]) => ({
      path,
      name: isRecord(meta) && typeof meta.name === "string" ? meta.name : "",
      version: isRecord(meta) && typeof meta.version === "string" ? meta.version : undefined,
    }))
    .filter((workspace) => workspace.name);
  const packages = [];
  for (const entry of Object.values(lock.packages)) {
    const spec = Array.isArray(entry) ? entry[0] : undefined;
    if (typeof spec !== "string") continue;
    const at = spec.lastIndexOf("@");
    if (at <= 0) continue;
    const name = spec.slice(0, at);
    const version = spec.slice(at + 1);
    if (LINK_PREFIXES.some((prefix) => version.startsWith(prefix))) continue;
    packages.push({ name, version });
  }
  return { workspaces, packages };
}

// ── Python manifests ──

/**
 * Splits one PEP 508 requirement into its name, version specifier and extras.
 * The environment marker is dropped: it selects platforms, not packages. The
 * version is set only for a single `==` clause, the one case where the manifest
 * states the exact version that gets installed; a range or a direct URL leaves
 * it undefined.
 * @param {string} text
 * @returns {{ name: string, specifier: string, extras: string[], version?: string, url: boolean }}
 */
export function parsePep508(text) {
  const withoutMarker = text.split(";")[0].trim();
  const match = /^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)\s*(\[[^\]]*\])?\s*(.*)$/.exec(withoutMarker);
  if (!match) throw new Error(`Unparseable Python requirement: ${text}`);
  const name = match[1];
  const extras = match[2] ? match[2].slice(1, -1).split(",").map((extra) => extra.trim()).filter(Boolean) : [];
  const specifier = match[3].trim();
  // After the name comes a version specifier or a direct URL; anything else is not a requirement.
  if (specifier && !specifier.startsWith("@") && !/^(===|==|!=|~=|<=|>=|<|>)/.test(specifier)) {
    throw new Error(`Unparseable Python requirement: ${text}`);
  }
  const exact = /^===?\s*([^,]+)$/.exec(specifier);
  const version = exact && !exact[1].includes("*") ? exact[1].trim() : undefined;
  return { name, specifier, extras, version, url: specifier.startsWith("@") };
}

/**
 * Reads the requirement lines of a pip requirements file. Comments, blank
 * lines and options (`-r`, `--index-url`, …) are dropped; `--hash` tokens are
 * stripped from the requirement they belong to. Continuation lines are joined
 * first, so a requirement spread over several lines is one entry.
 * @param {string} text
 * @returns {{ name: string, specifier: string, extras: string[], version?: string, url: boolean }[]}
 */
export function parseRequirements(text) {
  const joined = text.replace(/\\\r?\n\s*/g, " ");
  const requirements = [];
  for (const raw of joined.split(/\r?\n/)) {
    const line = stripComment(raw, "#").trim();
    // Option lines (-r, -e, --index-url, …) name no package; --hash belongs to the requirement before it.
    if (!line || line.startsWith("-")) continue;
    requirements.push(parsePep508(line.replace(/(^|\s)--\S+/g, "$1")));
  }
  return requirements;
}

/**
 * Reads the PEP 621 `[project]` table: the project's own name and version, its
 * `dependencies`, and every `[project.optional-dependencies]` extra. Nothing
 * else in a pyproject.toml declares runtime dependencies this generator can
 * resolve without a lockfile, so build-system requirements and tool tables are
 * ignored.
 * @param {string} text
 * @returns {{
 *   project?: { name: string, version?: string, description?: string, license?: string },
 *   dependencies: string[],
 *   optionalDependencies: { extra: string, text: string }[],
 * }}
 */
export function parsePyproject(text) {
  const lines = text.split(/\r?\n/);
  let section = "";
  let project;
  const dependencies = [];
  const optionalDependencies = [];
  let i = 0;
  while (i < lines.length) {
    const line = stripComment(lines[i], "#").trim();
    i++;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1].trim();
      continue;
    }
    const pair = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line);
    if (!pair) continue;
    const [, key, value] = pair;
    if (section === "project" && ["name", "version", "description", "license"].includes(key)) {
      const literal = stringLiteral(value);
      if (literal !== undefined) project = { ...project, [key]: literal };
    } else if ((section === "project" && key === "dependencies") || section === "project.optional-dependencies") {
      let body = value;
      while (arrayEnd(body) === -1 && i < lines.length) {
        body += `\n${stripComment(lines[i], "#")}`;
        i++;
      }
      const strings = stringLiterals(body.slice(0, arrayEnd(body) === -1 ? undefined : arrayEnd(body)));
      if (section === "project") {
        dependencies.push(...strings);
      } else {
        optionalDependencies.push(...strings.map((text) => ({ extra: key, text })));
      }
    }
  }
  return { project, dependencies, optionalDependencies };
}

/** Cuts a `#` comment that starts the line or follows whitespace, outside string literals. */
function stripComment(line, marker) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === "\\") {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === marker && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

/** The content of a single-quoted string value, or undefined when the value is anything else. */
function stringLiteral(value) {
  const match = /^(["'])(.*)\1$/.exec(value.trim());
  return match ? match[2] : undefined;
}

/** Index of the `]` that closes an array, ignoring brackets inside string literals. */
function arrayEnd(body) {
  let quote = null;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "]") {
      return i;
    }
  }
  return -1;
}

/** Every string literal in a TOML array body, in order. */
function stringLiterals(body) {
  return [...body.matchAll(/"([^"]*)"|'([^']*)'/g)].map((match) => match[1] ?? match[2]);
}

// ── Package URLs ──

/**
 * `pkg:npm/…` for an npm package: scoped namespaces keep their `/` and the
 * `@` is percent-encoded; the whole name is lowercased, as the purl spec requires.
 * @param {string} name
 * @param {string | undefined} version
 * @returns {string}
 */
export function npmPurl(name, version) {
  const packageName = name.replace(/^@/, "%40").toLowerCase();
  return `pkg:npm/${packageName}${version ? `@${encodeURIComponent(version)}` : ""}`;
}

/**
 * `pkg:pypi/…` for a Python distribution, with the PEP 503 name normalisation
 * (lowercase, runs of `-`, `_`, `.` collapsed to `-`) PyPI itself uses.
 * @param {string} name
 * @param {string | undefined} version
 * @returns {string}
 */
export function pypiPurl(name, version) {
  const packageName = name.toLowerCase().replace(/[-_.]+/g, "-");
  return `pkg:pypi/${packageName}${version ? `@${encodeURIComponent(version)}` : ""}`;
}

// ── Assembly ──

/**
 * Builds the CycloneDX document for a repository root. The root package is the
 * `metadata.component`; every workspace, locked package and Python dependency
 * is a `components` entry, deduplicated by purl and sorted by `bom-ref` so the
 * output is stable regardless of directory order.
 * @param {string} root
 * @returns {Record<string, unknown>}
 */
export function buildSbom(root) {
  const lockPath = join(root, "bun.lock");
  if (!existsSync(lockPath)) throw new Error(`bun.lock not found under ${root}`);
  const rootPackage = readJson(join(root, "package.json"));
  const lock = parseBunLock(readFileSync(lockPath, "utf8"));
  const workers = join(root, "workers");
  const components = [];

  // Workspaces other than the root, which is the metadata component.
  for (const workspace of lock.workspaces) {
    if (workspace.path === "") continue;
    const manifest = readJsonOrNull(join(root, workspace.path, "package.json"));
    components.push(npmComponent({
      type: "application",
      name: manifest?.name ?? workspace.name,
      version: manifest?.version ?? workspace.version,
      description: manifest?.description,
      license: manifest?.license,
      manifest: "bun.lock",
    }));
  }
  for (const pkg of lock.packages) components.push(npmComponent({ type: "library", manifest: "bun.lock", ...pkg }));

  // Workers keep their own lockfiles outside the workspace graph.
  for (const path of findFiles(workers, (name) => name === "bun.lock")) {
    const manifest = toPosix(relative(root, path));
    const nested = parseBunLock(readFileSync(path, "utf8"));
    for (const workspace of nested.workspaces) {
      const pkg = readJsonOrNull(join(path, "..", workspace.path, "package.json"));
      if (!pkg?.name) continue;
      components.push(npmComponent({
        type: "application",
        name: pkg.name,
        version: pkg.version,
        description: pkg.description,
        license: pkg.license,
        manifest,
      }));
    }
    for (const pkg of nested.packages) components.push(npmComponent({ type: "library", manifest, ...pkg }));
  }

  // Python workers declare dependencies without a lockfile, so ranges stay ranges.
  for (const path of findFiles(workers, (name) => name === "pyproject.toml")) {
    const manifest = toPosix(relative(root, path));
    const pyproject = parsePyproject(readFileSync(path, "utf8"));
    if (pyproject.project?.name) {
      components.push(component({
        type: "application",
        name: pyproject.project.name,
        version: pyproject.project.version,
        purl: pypiPurl(pyproject.project.name, pyproject.project.version),
        description: pyproject.project.description,
        license: pyproject.project.license,
        properties: [{ name: PROP_MANIFEST, value: manifest }],
      }));
    }
    for (const text of pyproject.dependencies) components.push(pythonComponent(parsePep508(text), manifest));
    for (const { extra, text } of pyproject.optionalDependencies) {
      components.push(pythonComponent(parsePep508(text), manifest, extra));
    }
  }
  for (const path of findFiles(workers, (name) => /^requirements[^/]*\.txt$/.test(name))) {
    const manifest = toPosix(relative(root, path));
    for (const requirement of parseRequirements(readFileSync(path, "utf8"))) {
      components.push(pythonComponent(requirement, manifest));
    }
  }

  const unique = new Map();
  for (const entry of components) {
    const existing = unique.get(entry["bom-ref"]);
    if (existing) mergeProperties(existing, entry);
    else unique.set(entry["bom-ref"], entry);
  }
  const sorted = [...unique.values()].sort((a, b) => compareCodePoints(a["bom-ref"], b["bom-ref"]));

  const bom = { bomFormat: "CycloneDX", specVersion: SPEC_VERSION, version: 1 };
  const metadata = {
    tools: {
      components: [{
        type: "application",
        name: "generate-sbom.mjs",
        description: "Zero-dependency CycloneDX SBOM generator (scripts/ci/)",
      }],
    },
    component: component({
      type: "application",
      name: rootPackage.name,
      version: rootPackage.version,
      purl: npmPurl(rootPackage.name, rootPackage.version),
      description: rootPackage.description,
      license: rootPackage.license,
      properties: [],
    }),
  };
  const timestamp = timestampFromEnv();
  if (timestamp) metadata.timestamp = timestamp;
  bom.metadata = metadata;
  bom.components = sorted;
  return bom;
}

/** Serialises the document with a trailing newline, the form every consumer and diff expects. */
export function renderSbom(bom) {
  return `${JSON.stringify(bom, null, 2)}\n`;
}

function npmComponent({ type, name, version, description, license, manifest }) {
  return component({
    type,
    name,
    version,
    purl: npmPurl(name, version),
    description,
    license,
    properties: [{ name: PROP_MANIFEST, value: manifest }],
  });
}

function pythonComponent(requirement, manifest, extra) {
  const properties = [{ name: PROP_MANIFEST, value: manifest }];
  if (extra) properties.push({ name: PROP_PYTHON_EXTRA, value: extra });
  // A range is not a version; keep the constraint so a consumer still sees what was asked for.
  if (!requirement.version && !requirement.url) properties.push({ name: PROP_PYTHON_SPECIFIER, value: requirement.specifier });
  return component({
    type: "library",
    name: requirement.name,
    version: requirement.version,
    purl: pypiPurl(requirement.name, requirement.version),
    properties,
  });
}

/** A CycloneDX component with every optional field omitted rather than null. */
function component({ type, name, version, purl, description, license, properties }) {
  const entry = { type, "bom-ref": purl, name, purl };
  if (version) entry.version = version;
  if (description) entry.description = description;
  if (isSpdxId(license)) entry.licenses = [{ license: { id: license } }];
  if (properties.length > 0) entry.properties = properties;
  return entry;
}

/** True for a bare SPDX identifier expression such as `MIT` or `AGPL-3.0-or-later`. */
function isSpdxId(license) {
  return typeof license === "string" && /^[A-Za-z0-9.+-]+$/.test(license);
}

/** Folds a duplicate component's properties into the first one, joining differing values of the same name. */
function mergeProperties(target, duplicate) {
  for (const property of duplicate.properties ?? []) {
    const existing = target.properties.find((candidate) => candidate.name === property.name);
    if (!existing) {
      target.properties.push(property);
    } else if (!existing.value.split(", ").includes(property.value)) {
      existing.value = [...existing.value.split(", "), property.value].sort(compareCodePoints).join(", ");
    }
  }
}

function timestampFromEnv() {
  const raw = process.env.SOURCE_DATE_EPOCH;
  return raw && /^\d+$/.test(raw) ? new Date(Number(raw) * 1000).toISOString() : undefined;
}

/** Every file under `dir` (when it exists) matching `accept`, depth-first in sorted order, skipping vendored trees. */
function findFiles(dir, accept) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const entry of readdirSync(dir).sort()) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) found.push(...findFiles(path, accept));
    else if (accept(entry)) found.push(path);
  }
  return found;
}

function readJson(path) {
  const parsed = readJsonOrNull(path);
  if (!isRecord(parsed)) throw new Error(`${path}: expected a JSON object`);
  return parsed;
}

function readJsonOrNull(path) {
  if (!existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, "utf8"));
  return isRecord(parsed) ? parsed : null;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function compareCodePoints(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function toPosix(path) {
  return path.split("\\").join("/");
}

// ── CLI ──

/**
 * Runs the command line. Returns the process exit code: 0 on success, 1 when the
 * tree cannot be read into an SBOM, 2 for a usage error.
 * @param {string[]} argv
 * @returns {number}
 */
export function main(argv = process.argv.slice(2)) {
  let root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
  let out = DEFAULT_OUTPUT;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(usage());
      return 0;
    }
    const value = argv[i + 1];
    if ((arg === "--root" || arg === "--out") && value !== undefined && !value.startsWith("--")) {
      if (arg === "--root") root = resolve(value);
      else out = value;
      i++;
    } else {
      process.stderr.write(`generate-sbom: unknown or incomplete option '${arg}'\n\n${usage()}`);
      return 2;
    }
  }
  try {
    const bom = buildSbom(root);
    const json = renderSbom(bom);
    if (out === "-") {
      process.stdout.write(json);
    } else {
      const target = resolve(root, out);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, json);
      process.stderr.write(`generate-sbom: wrote ${bom.components.length} components to ${target}\n`);
    }
    return 0;
  } catch (error) {
    process.stderr.write(`generate-sbom: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

function usage() {
  return [
    "Usage: node scripts/ci/generate-sbom.mjs [--root DIR] [--out FILE]",
    "",
    "Writes a deterministic CycloneDX 1.5 JSON SBOM of every locked dependency.",
    "  --root DIR   repository root to scan (default: this script's repository)",
    `  --out FILE   output path, relative to --root, or "-" for stdout (default: ${DEFAULT_OUTPUT})`,
    "",
    "SOURCE_DATE_EPOCH, when set, stamps metadata.timestamp; otherwise the document",
    "carries no timestamp so the same tree always yields the same bytes.",
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main();
}
