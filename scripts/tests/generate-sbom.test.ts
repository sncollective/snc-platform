import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  buildSbom,
  npmPurl,
  parseBunLock,
  parseJsonc,
  parsePep508,
  parsePyproject,
  parseRequirements,
  pypiPurl,
  renderSbom,
} from "../ci/generate-sbom.mjs";

const REPO_ROOT = join(import.meta.dir, "..", "..");
const SCRIPT = join(REPO_ROOT, "scripts", "ci", "generate-sbom.mjs");

/** The parts of a CycloneDX document the assertions read; the generator is untyped JavaScript. */
interface Bom {
  readonly bomFormat: string;
  readonly specVersion: string;
  readonly metadata: { readonly timestamp?: string; readonly component: Component };
  readonly components: Component[];
}

interface Component {
  readonly type: string;
  readonly name: string;
  readonly "bom-ref": string;
  readonly purl: string;
  readonly version?: string;
  readonly description?: string;
  readonly licenses?: { readonly license: { readonly id: string } }[];
  readonly properties?: { readonly name: string; readonly value: string }[];
}

/** Writes a `{ "path": "contents" }` tree under a fresh temporary directory and returns that directory. */
function writeTree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "snc-generate-sbom-"));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  return root;
}

function property(component: Component, name: string): string | undefined {
  return component.properties?.find((candidate) => candidate.name === name)?.value;
}

/** A repository that exercises every manifest shape the generator reads. */
function fixtureTree(): Record<string, string> {
  return {
    "package.json": JSON.stringify({
      name: "acme",
      version: "1.0.0",
      description: "Acme root",
      license: "MIT",
    }),
    // Trailing commas throughout; `alias` and `nested/real` both resolve to the same package.
    "bun.lock": `{
  "lockfileVersion": 1,
  "workspaces": {
    "": { "name": "acme", },
    "apps/api": { "name": "@acme/api", "version": "2.0.0", },
    "packages/lib": { "name": "@acme/lib", },
  },
  "packages": {
    "@acme/api": ["@acme/api@workspace:apps/api"],
    "@scope/pkg": ["@scope/pkg@1.2.3", "", {}, "sha512-abc=="],
    "alias": ["real@9.9.9", "", {}],
    "nested/real": ["real@9.9.9", "", {}],
    "plain": ["plain@0.0.1", "", {}],
  },
}`,
    "apps/api/package.json": JSON.stringify({
      name: "@acme/api",
      version: "2.0.0",
      description: "Acme API",
      license: "Apache-2.0",
    }),
    "packages/lib/package.json": JSON.stringify({
      name: "@acme/lib",
      version: "0.1.0",
      license: "SEE LICENSE IN LICENSE",
    }),
    "workers/render/package.json": JSON.stringify({ name: "@acme/worker" }),
    "workers/render/bun.lock": `{
  "lockfileVersion": 1,
  "workspaces": { "": { "name": "@acme/worker" } },
  "packages": {
    "@scope/pkg": ["@scope/pkg@1.2.3", "", {}],
    "pdf-lib": ["pdf-lib@1.0.0", "", {}],
  },
}`,
    "workers/photo/pyproject.toml": `[build-system]
requires = ["hatchling>=1.26"]  # not a runtime dependency
build-backend = "hatchling.build"

[project]
name = "acme-photo"
version = "0.5.0"
description = "Photo worker #1"
license = "MIT"
dependencies = [
  "numpy>=2.0,<3",  # arrays keep going
  "Some_Pkg[extra]>=1.0",
]

[project.optional-dependencies]
gpu = [
  "gpu-tool==2.0",
]

[tool.hatch.build.targets.wheel]
packages = ["acme_photo"]
`,
    "workers/photo/requirements.txt": `# pinned and ranged
--index-url https://pypi.example/simple
-r other.txt
Pinned==3.2.1 \\
    --hash=sha256:abc
ranged>=1, <2 ; python_version >= "3.12"
direct @ https://example.com/direct-1.0-py3-none-any.whl#sha256=abc
`,
    // A vendored copy must never be mistaken for a first-party manifest.
    "workers/photo/node_modules/vendored/requirements.txt": "should-not-appear==1.0\n",
  };
}

describe("generate-sbom parsers", () => {
  it("parses JSON with trailing commas, comments and brackets inside strings", () => {
    expect(parseJsonc('{ "a": [1, 2,], "b": "x,}y", /* c */ } // end')).toEqual({ a: [1, 2], b: "x,}y" });
  });

  it("reads workspaces and registry packages from a Bun lockfile, skipping workspace links", () => {
    const lock = parseBunLock(`{
      "workspaces": { "": { "name": "acme" }, "apps/api": { "name": "@acme/api", "version": "2.0.0" } },
      "packages": {
        "@acme/api": ["@acme/api@workspace:apps/api"],
        "@scope/pkg": ["@scope/pkg@1.2.3", "", {}, "sha512-x=="],
        "alias": ["real@9.9.9", "", {}],
      },
    }`);

    expect(lock.workspaces).toEqual([{ path: "", name: "acme", version: undefined }, { path: "apps/api", name: "@acme/api", version: "2.0.0" }]);
    expect(lock.packages).toEqual([{ name: "@scope/pkg", version: "1.2.3" }, { name: "real", version: "9.9.9" }]);
  });

  it("rejects a lockfile without a packages object", () => {
    expect(() => parseBunLock('{"workspaces": {}}')).toThrow("bun.lock");
  });

  it("encodes npm and PyPI package URLs the way the registries name them", () => {
    expect(npmPurl("@Scope/Some-Pkg", "1.0.0")).toBe("pkg:npm/%40scope/some-pkg@1.0.0");
    expect(npmPurl("plain")).toBe("pkg:npm/plain");
    expect(pypiPurl("Some_Pkg.Name", "2.0")).toBe("pkg:pypi/some-pkg-name@2.0");
    expect(pypiPurl("Pillow")).toBe("pkg:pypi/pillow");
  });

  it("takes the version only from a single == clause and drops markers and extras", () => {
    expect(parsePep508('Pillow==11.1.0 ; python_version >= "3.12"')).toEqual({
      name: "Pillow",
      specifier: "==11.1.0",
      extras: [],
      version: "11.1.0",
      url: false,
    });
    expect(parsePep508("numpy>=2.0,<3").version).toBeUndefined();
    expect(parsePep508("pkg[extra1, extra2]~=1.20").extras).toEqual(["extra1", "extra2"]);
    expect(parsePep508("wild==1.2.*").version).toBeUndefined();
    expect(parsePep508("direct @ https://example.com/x.whl")).toMatchObject({ name: "direct", version: undefined, url: true });
    expect(() => parsePep508("not a requirement!")).toThrow("Unparseable Python requirement");
  });

  it("reads requirement lines, dropping options and hashes and joining continuations", () => {
    const parsed = parseRequirements(
      [
        "# comment",
        "--index-url https://example/simple",
        "-r other.txt",
        "Pinned==3.2.1 \\",
        "    --hash=sha256:abc",
        "ranged>=1,<2 ; python_version >= '3.12'",
        "direct @ https://example.com/x.whl#sha256=abc",
        "",
      ].join("\n"),
    );

    expect(parsed.map((requirement) => [requirement.name, requirement.version])).toEqual([
      ["Pinned", "3.2.1"],
      ["ranged", undefined],
      ["direct", undefined],
    ]);
  });

  it("reads the PEP 621 project table, including bracketed names in multi-line arrays and extras", () => {
    const parsed = parsePyproject(`[build-system]
requires = ["hatchling>=1.26"]
backend = "hatchling.build"

[project]
name = "acme-photo"  # the project
version = "0.5.0"
description = "Photos #1"
dependencies = [
  "numpy>=2.0,<3",
  "Some_Pkg[extra]>=1.0",
]

[project.optional-dependencies]
gpu = ["gpu-tool==2.0"]
cpu = []

[tool.other]
dependencies = ["ignored==9.9"]
`);

    expect(parsed.project).toEqual({ name: "acme-photo", version: "0.5.0", description: "Photos #1" });
    expect(parsed.dependencies).toEqual(["numpy>=2.0,<3", "Some_Pkg[extra]>=1.0"]);
    expect(parsed.optionalDependencies).toEqual([{ extra: "gpu", text: "gpu-tool==2.0" }]);
  });
});

describe("generate-sbom document", () => {
  it("describes the root as the metadata component and everything else as sorted, deduplicated components", () => {
    const root = writeTree(fixtureTree());
    try {
      const bom = buildSbom(root) as Bom;
      const byRef = new Map(bom.components.map((component) => [component["bom-ref"], component]));
      const refs = bom.components.map((component) => component["bom-ref"]);

      expect(bom.bomFormat).toBe("CycloneDX");
      expect(bom.specVersion).toBe("1.5");
      expect(bom.metadata.component).toMatchObject({
        type: "application",
        name: "acme",
        version: "1.0.0",
        purl: "pkg:npm/acme@1.0.0",
        licenses: [{ license: { id: "MIT" } }],
      });

      expect(refs).toEqual([...refs].sort());
      expect(new Set(refs).size).toBe(refs.length);

      // Workspaces are applications carrying whatever their package.json states.
      expect(byRef.get("pkg:npm/%40acme/api@2.0.0")).toMatchObject({
        type: "application",
        name: "@acme/api",
        description: "Acme API",
        licenses: [{ license: { id: "Apache-2.0" } }],
      });
      expect(byRef.get("pkg:npm/%40acme/lib@0.1.0")?.licenses).toBeUndefined();
      const worker = byRef.get("pkg:npm/%40acme/worker")!;
      expect(worker).toMatchObject({ type: "application", name: "@acme/worker" });
      expect("version" in worker).toBe(false);

      // Alias and nested keys that resolve to one package yield one component; links are not packages.
      expect(byRef.get("pkg:npm/real@9.9.9")).toMatchObject({ type: "library", name: "real" });
      expect(byRef.has("pkg:npm/%40acme/api@workspace:apps/api")).toBe(false);

      // The same package reached through two lockfiles is one component naming both manifests.
      expect(property(byRef.get("pkg:npm/%40scope/pkg@1.2.3")!, "snc:source-manifest")).toBe("bun.lock, workers/render/bun.lock");
      expect(property(byRef.get("pkg:npm/pdf-lib@1.0.0")!, "snc:source-manifest")).toBe("workers/render/bun.lock");

      // Python ranges stay ranges, with the constraint kept; extras are named; vendored trees are skipped.
      expect(byRef.get("pkg:pypi/numpy")).toMatchObject({ type: "library", name: "numpy" });
      expect("version" in byRef.get("pkg:pypi/numpy")!).toBe(false);
      expect(property(byRef.get("pkg:pypi/numpy")!, "snc:python-specifier")).toBe(">=2.0,<3");
      expect(byRef.get("pkg:pypi/some-pkg")?.name).toBe("Some_Pkg");
      expect(byRef.get("pkg:pypi/pinned@3.2.1")).toMatchObject({ name: "Pinned", version: "3.2.1" });
      expect(property(byRef.get("pkg:pypi/pinned@3.2.1")!, "snc:python-specifier")).toBeUndefined();
      expect(byRef.get("pkg:pypi/gpu-tool@2.0")?.properties).toEqual([
        { name: "snc:source-manifest", value: "workers/photo/pyproject.toml" },
        { name: "snc:python-extra", value: "gpu" },
      ]);
      const direct = byRef.get("pkg:pypi/direct")!;
      expect(direct.version).toBeUndefined();
      expect(property(direct, "snc:python-specifier")).toBeUndefined();
      expect(byRef.get("pkg:pypi/acme-photo@0.5.0")).toMatchObject({ type: "application", description: "Photo worker #1", licenses: [{ license: { id: "MIT" } }] });
      expect(refs.some((ref) => ref.includes("should-not-appear"))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("is byte-identical across runs and carries a timestamp only when SOURCE_DATE_EPOCH is set", () => {
    const root = writeTree(fixtureTree());
    const previous = process.env.SOURCE_DATE_EPOCH;
    try {
      expect(renderSbom(buildSbom(root))).toBe(renderSbom(buildSbom(root)));
      expect((buildSbom(root) as Bom).metadata.timestamp).toBeUndefined();

      process.env.SOURCE_DATE_EPOCH = "1700000000";
      expect((buildSbom(root) as Bom).metadata.timestamp).toBe("2023-11-14T22:13:20.000Z");

      process.env.SOURCE_DATE_EPOCH = "not-a-number";
      expect((buildSbom(root) as Bom).metadata.timestamp).toBeUndefined();
    } finally {
      if (previous === undefined) delete process.env.SOURCE_DATE_EPOCH;
      else process.env.SOURCE_DATE_EPOCH = previous;
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a tree without a lockfile instead of emitting an empty inventory", () => {
    const root = writeTree({ "package.json": '{"name":"acme"}' });
    try {
      expect(() => buildSbom(root)).toThrow("bun.lock not found");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("inventories the real repository: every workspace, both worker manifests and hundreds of locked packages", () => {
    const bom = buildSbom(REPO_ROOT) as Bom;
    const refs = bom.components.map((component) => component["bom-ref"]);
    const apiVersion = (JSON.parse(readFileSync(join(REPO_ROOT, "apps/api/package.json"), "utf8")) as { version: string }).version;

    expect(bom.metadata.component.name).toBe("snc");
    expect(bom.components.length).toBeGreaterThan(800);
    expect(refs).toEqual([...refs].sort());
    expect(refs).toContain(`pkg:npm/%40snc/api@${apiVersion}`);
    expect(refs).toContain("pkg:npm/%40snc/template-render-worker");
    expect(refs).toContain("pkg:pypi/snc-photo-treatment@0.1.0");
    expect(bom.components.every((component) => component.purl === component.purl.toLowerCase() || component.purl.startsWith("pkg:pypi/"))).toBe(true);
  });
});

describe("generate-sbom command line", () => {
  function run(args: string[], cwd: string): ReturnType<typeof spawnSync> {
    return spawnSync(process.execPath, [SCRIPT, "--root", cwd, ...args], { cwd, encoding: "utf8" });
  }

  it("writes sbom.cdx.json under --root and reports the component count", () => {
    const root = writeTree(fixtureTree());
    try {
      const result = run([], root);

      expect(result.status).toBe(0);
      expect(result.stderr).toContain("components");
      const written = JSON.parse(readFileSync(join(root, "sbom.cdx.json"), "utf8")) as Bom;
      expect(written.specVersion).toBe("1.5");
      expect(written.components.length).toBeGreaterThan(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("writes to stdout with --out - and to a nested path with --out", () => {
    const root = writeTree(fixtureTree());
    try {
      const toStdout = run(["--out", "-"], root);
      expect(toStdout.status).toBe(0);
      expect((JSON.parse(toStdout.stdout) as Bom).bomFormat).toBe("CycloneDX");

      const nested = run(["--out", "reports/sbom.json"], root);
      expect(nested.status).toBe(0);
      expect(existsSync(join(root, "reports/sbom.json"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("exits 1 for a tree it cannot read, 2 for a usage error and 0 for --help", () => {
    const empty = mkdtempSync(join(tmpdir(), "snc-generate-sbom-empty-"));
    try {
      expect(run([], empty).status).toBe(1);
      expect(run(["--root", empty], empty).stderr).toContain("bun.lock not found");
      expect(run(["--bogus"], empty).status).toBe(2);
      expect(run(["--root"], empty).status).toBe(2);
      const help = run(["--help"], empty);
      expect(help.status).toBe(0);
      expect(help.stdout).toContain("--out FILE");
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
