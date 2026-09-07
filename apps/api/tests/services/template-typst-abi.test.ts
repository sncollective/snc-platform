import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

const workerPath = resolve(import.meta.dirname, "../../../../workers/template-render/src/typst-worker.ts");
const wrapperPath = resolve(import.meta.dirname, "../../../../workers/template-render/src/typst-wrapper.typ");

let workerSource: string;
let wrapperSource: string;

beforeAll(async () => {
  [workerSource, wrapperSource] = await Promise.all([
    readFile(workerPath, "utf8"),
    readFile(wrapperPath, "utf8"),
  ]);
});

describe("fixed Typst worker ABI", () => {
  it("keeps trusted engine probing before package source mapping", () => {
    expect(workerSource).toContain('const ENGINE_VERSION = "0.14.2"');
    expect(workerSource).toContain('descriptor.source.engineVersion !== ENGINE_VERSION');
    expect(workerSource).toContain('const trustedProbe = "#metadata(str(sys.version)) <snc-trusted-engine-version>"');
    expect(workerSource.indexOf('compiler.addSource("/platform/probe.typ"')).toBeGreaterThanOrEqual(0);
    expect(workerSource.indexOf('compiler.addSource("/platform/probe.typ"')).toBeLessThan(workerSource.indexOf('compiler.addSource(`/package/${asset.path}`'));
    expect(workerSource).toContain('if (result !== ENGINE_VERSION)');
  });

  it("rejects mutable or unproven font formats and maps only virtual package paths", () => {
    expect(workerSource).toContain("ttf|otf");
    expect(workerSource).toContain("font format is not supported");
    expect(workerSource).toContain('compiler.mapShadow(`/package/${asset.path}`');
    expect(workerSource).toContain('compiler.mapShadow("/job/data.json"');
    expect(workerSource).toContain('globalThis.fetch = (async () => { throw new Error("external fetch is denied"); })');
    expect(workerSource).toContain('assets: false');
    expect(workerSource).not.toContain('eval(');
  });

  it("has one trusted wrapper metadata record and the fixed render call", () => {
    expect((wrapperSource.match(/<snc-runtime-layout>/g) ?? []).length).toBe(1);
    expect(wrapperSource).toContain('#import "__SNC_ENTRYPOINT_PATH__" as template');
    expect(wrapperSource).toContain('template.render(data.bindings)');
    expect(wrapperSource).toContain('#if type(body) != content');
    expect(wrapperSource).toContain('layout(size =>');
    expect(wrapperSource).toContain('measure(body, width: size.width)');
    expect(wrapperSource).toContain('#block(width: size.width, breakable: false)[#body]');
    expect(wrapperSource).toContain('sys.inputs.at("data-path")');
    expect(wrapperSource).toContain('sys.inputs.at("variant-id")');
    expect(wrapperSource).toContain('sys.inputs.at("job-id")');
    expect(wrapperSource).toContain('fallback: false');
  });
});
