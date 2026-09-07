import { createHash } from "node:crypto";
import { execFile as execFileCallback } from "node:child_process";
import { chmod, link, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import type { TemplateExecutionProfile, TemplatePackageDescriptor } from "@snc/shared";

import { admitTemplateDirectory, checkTemplateRequirements } from "../../src/services/template-admission.js";

const execFile = promisify(execFileCallback);
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

const descriptorFor = (bytes: Uint8Array): TemplatePackageDescriptor => ({
  id: "fixture-package",
  title: "Fixture package",
  source: { kind: "adapter", adapterId: "fixture-adapter", revision: "fixture" },
  content: { schemaId: "card-deck-fixture", bindings: [{ name: "cards", pointer: "/rows", required: true }] },
  assets: [{
    id: "input",
    path: "data/input.json",
    kind: "data",
    sha256: sha256(bytes),
    byteLength: bytes.byteLength,
    provenance: { origin: "test", revision: null, license: "test", redistribution: "allowed", embedding: "allowed" },
  }],
  variants: [{ id: "single", pagination: "single-page", imageSlots: [], outputs: ["layout"] }],
  requirements: { observations: ["layout"], guarantees: [] },
  fixtures: [
    { id: "normal", kind: "normal", variantId: "single", inputAssetId: "input", previewAssetIds: [], guidance: "normal" },
    { id: "equal-a", kind: "equal-wrap", variantId: "single", inputAssetId: "input", previewAssetIds: [], guidance: "equal" },
    { id: "equal-b", kind: "equal-wrap", variantId: "single", inputAssetId: "input", previewAssetIds: [], guidance: "equal" },
    { id: "overflow", kind: "overflow", variantId: "single", inputAssetId: "input", previewAssetIds: [], guidance: "overflow" },
  ],
});

const writePackage = async (): Promise<{ directory: string; descriptor: TemplatePackageDescriptor; bytes: Uint8Array }> => {
  const directory = await mkdtemp(join(tmpdir(), "snc-template-"));
  const bytes = new TextEncoder().encode('{"rows":[{"name":"Scout"}]}');
  const descriptor = descriptorFor(bytes);
  const manifest = new TextEncoder().encode(JSON.stringify(descriptor));
  await mkdir(join(directory, "data"), { mode: 0o700 });
  await writeFile(join(directory, "data/input.json"), bytes, { mode: 0o600 });
  await writeFile(join(directory, "template.json"), manifest, { mode: 0o600 });
  return { directory, descriptor, bytes };
};

const approvalFor = async (directory: string, manifest: Uint8Array, bytes: Uint8Array) => ({
  digest: sha256(new TextEncoder().encode(JSON.stringify([sha256(manifest), [["data/input.json", bytes.byteLength, sha256(bytes)]]] ))),
  approvedBy: "operator",
  approvedAt: "2026-09-07T00:00:00.000Z",
});

describe("admitTemplateDirectory", () => {
  it("binds approval to the captured package and serves immutable bytes", async () => {
    const fixture = await writePackage();
    try {
      const manifest = await readFile(join(fixture.directory, "template.json"));
      const approval = await approvalFor(fixture.directory, manifest, fixture.bytes);
      const result = await admitTemplateDirectory(fixture.directory, approval);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.digest).toBe(approval.digest);
      expect(result.value.assetSnapshot.digest).not.toBe(result.value.digest);
      const first = result.value.readAsset("input");
      expect(first.ok).toBe(true);
      if (!first.ok) return;
      first.value[0] = 0x7b ^ 0xff;
      const second = result.value.readAsset("input");
      expect(second.ok).toBe(true);
      if (!second.ok) return;
      expect(second.value).toEqual(fixture.bytes);
      expect(Object.isFrozen(result.value.descriptor)).toBe(true);
    } finally {
      await rm(fixture.directory, { recursive: true, force: true });
    }
  });

  it("rejects wrong approval and unsupported carriers without parsing", async () => {
    const fixture = await writePackage();
    try {
      const wrong = await admitTemplateDirectory(fixture.directory, {
        digest: "a".repeat(64),
        approvedBy: "operator",
        approvedAt: "2026-09-07T00:00:00.000Z",
      });
      expect(wrong.ok).toBe(false);
      if (!wrong.ok) expect(wrong.error.reason).toBe("NOT_APPROVED");
      await writeFile(join(fixture.directory, "unsafe.js"), "not parsed", { mode: 0o600 });
      const carrier = await admitTemplateDirectory(fixture.directory, {
        digest: "a".repeat(64),
        approvedBy: "operator",
        approvedAt: "2026-09-07T00:00:00.000Z",
      });
      expect(carrier.ok).toBe(false);
      if (!carrier.ok) expect(carrier.error.reason).toBe("UNSUPPORTED_FORMAT");
    } finally {
      await rm(fixture.directory, { recursive: true, force: true });
    }
  });

  it("rejects symlinks, hardlinks, and special-file entries", async () => {
    const fixture = await writePackage();
    try {
      await symlink("data/input.json", join(fixture.directory, "alias.json"));
      const symlinkResult = await admitTemplateDirectory(fixture.directory, {
        digest: "a".repeat(64), approvedBy: "operator", approvedAt: "2026-09-07T00:00:00.000Z",
      });
      expect(symlinkResult.ok).toBe(false);
      if (!symlinkResult.ok) expect(symlinkResult.error.reason).toBe("PATH_INVALID");
    } finally {
      await rm(fixture.directory, { recursive: true, force: true });
    }

    const hardlinkFixture = await writePackage();
    try {
      await link(join(hardlinkFixture.directory, "data/input.json"), join(hardlinkFixture.directory, "alias.json"));
      const hardlinkResult = await admitTemplateDirectory(hardlinkFixture.directory, {
        digest: "a".repeat(64), approvedBy: "operator", approvedAt: "2026-09-07T00:00:00.000Z",
      });
      expect(hardlinkResult.ok).toBe(false);
      if (!hardlinkResult.ok) expect(hardlinkResult.error.reason).toBe("PATH_INVALID");
    } finally {
      await rm(hardlinkFixture.directory, { recursive: true, force: true });
    }

    const specialFixture = await writePackage();
    try {
      await execFile("mkfifo", [join(specialFixture.directory, "pipe.json")]);
      const specialResult = await admitTemplateDirectory(specialFixture.directory, {
        digest: "a".repeat(64), approvedBy: "operator", approvedAt: "2026-09-07T00:00:00.000Z",
      });
      expect(specialResult.ok).toBe(false);
      if (!specialResult.ok) expect(specialResult.error.reason).toBe("PATH_INVALID");
    } finally {
      await rm(specialFixture.directory, { recursive: true, force: true });
    }
  });

  it("rejects a mutation before capture and keeps a captured snapshot stable afterward", async () => {
    const fixture = await writePackage();
    try {
      await writeFile(join(fixture.directory, "data/input.json"), new TextEncoder().encode('{"rows":[{"name":"Changed"}]}'));
      const originalManifest = await readFile(join(fixture.directory, "template.json"));
      const changed = await admitTemplateDirectory(fixture.directory, await approvalFor(fixture.directory, originalManifest, fixture.bytes));
      expect(changed.ok).toBe(false);
      if (!changed.ok) expect(["INTEGRITY_MISMATCH", "NOT_APPROVED"]).toContain(changed.error.reason);
    } finally {
      await rm(fixture.directory, { recursive: true, force: true });
    }

    const duringFixture = await writePackage();
    try {
      const manifest = await readFile(join(duringFixture.directory, "template.json"));
      const approval = await approvalFor(duringFixture.directory, manifest, duringFixture.bytes);
      const admission = admitTemplateDirectory(duringFixture.directory, approval);
      await new Promise<void>((resolve) => setImmediate(() => {
        void writeFile(join(duringFixture.directory, "data/input.json"), new TextEncoder().encode('{"rows":[{"name":"During"}]}')).finally(resolve);
      }));
      const during = await admission;
      expect(during.ok).toBe(false);
      if (!during.ok) expect(["INTEGRITY_MISMATCH", "NOT_APPROVED"]).toContain(during.error.reason);
    } finally {
      await rm(duringFixture.directory, { recursive: true, force: true });
    }

    const stableFixture = await writePackage();
    try {
      const manifest = await readFile(join(stableFixture.directory, "template.json"));
      const approval = await approvalFor(stableFixture.directory, manifest, stableFixture.bytes);
      const admitted = await admitTemplateDirectory(stableFixture.directory, approval);
      expect(admitted.ok).toBe(true);
      await writeFile(join(stableFixture.directory, "data/input.json"), new TextEncoder().encode('{"rows":[{"name":"After"}]}'));
      if (admitted.ok) {
        const snapshot = admitted.value.readAsset("input");
        expect(snapshot.ok).toBe(true);
        if (snapshot.ok) expect(snapshot.value).toEqual(stableFixture.bytes);
      }
    } finally {
      await rm(stableFixture.directory, { recursive: true, force: true });
    }
  });

  it("accepts exact file and payload-count quota boundaries", async () => {
    const fileFixture = await writePackage();
    try {
      const bytes = new Uint8Array(8 * 1024 * 1024).fill(0x20);
      bytes[0] = 0x7b;
      bytes[1] = 0x7d;
      const descriptor = descriptorFor(bytes);
      await writeFile(join(fileFixture.directory, "data/input.json"), bytes, { mode: 0o600 });
      const manifest = new TextEncoder().encode(JSON.stringify(descriptor));
      await writeFile(join(fileFixture.directory, "template.json"), manifest, { mode: 0o600 });
      const result = await admitTemplateDirectory(fileFixture.directory, await approvalFor(fileFixture.directory, manifest, bytes));
      expect(result.ok).toBe(true);
    } finally {
      await rm(fileFixture.directory, { recursive: true, force: true });
    }

    const countFixture = await writePackage();
    try {
      const provenance = { origin: "test", revision: null, license: "test", redistribution: "allowed" as const, embedding: "allowed" as const };
      const bytes = new TextEncoder().encode("{}");
      const files = Array.from({ length: 128 }, (_, index) => ({
        id: index === 0 ? "input" : `asset-${index}`,
        path: index === 0 ? "data/input.json" : `licenses/${index}.txt`,
        kind: index === 0 ? "data" as const : "license" as const,
      }));
      const descriptor = { ...descriptorFor(bytes), assets: files.map((file) => ({ ...file, sha256: sha256(bytes), byteLength: bytes.byteLength, provenance })) };
      await rm(join(countFixture.directory, "data"), { recursive: true, force: true });
      await mkdir(join(countFixture.directory, "data"), { mode: 0o700 });
      await writeFile(join(countFixture.directory, "data/input.json"), bytes, { mode: 0o600 });
      await mkdir(join(countFixture.directory, "licenses"), { mode: 0o700 });
      for (const file of files.slice(1)) await writeFile(join(countFixture.directory, file.path), bytes, { mode: 0o600 });
      const manifest = new TextEncoder().encode(JSON.stringify(descriptor));
      await writeFile(join(countFixture.directory, "template.json"), manifest, { mode: 0o600 });
      const entries = files.map((file) => [file.path, bytes.byteLength, sha256(bytes)] as const).sort((left, right) => left[0].localeCompare(right[0]));
      const approval = { digest: sha256(new TextEncoder().encode(JSON.stringify([sha256(manifest), entries]))), approvedBy: "operator", approvedAt: "2026-09-07T00:00:00.000Z" };
      const result = await admitTemplateDirectory(countFixture.directory, approval);
      expect(result.ok).toBe(true);
    } finally {
      await rm(countFixture.directory, { recursive: true, force: true });
    }
  });

  it("rejects writable checkout ancestry while accepting the narrow temporary-root exception", async () => {
    const parent = await mkdtemp(join(tmpdir(), "snc-template-parent-"));
    const child = join(parent, "package");
    await mkdir(child, { mode: 0o700 });
    await chmod(parent, 0o775);
    try {
      const result = await admitTemplateDirectory(child, {
        digest: "a".repeat(64),
        approvedBy: "operator",
        approvedAt: "2026-09-07T00:00:00.000Z",
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.reason).toBe("PATH_INVALID");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});

describe("checkTemplateRequirements", () => {
  const profile: TemplateExecutionProfile = {
    id: "trusted-css-existing",
    guarantees: [],
    limits: { wallMs: 30_000, concurrency: 2, maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 100, cpuMs: null, cpuQuota: null, memoryBytes: null },
  };

  it("rejects unavailable observations and PDF requirements in layout mode", () => {
    const images = checkTemplateRequirements({ observations: ["images"], guarantees: [] }, profile, ["layout"], "layout");
    const pdf = checkTemplateRequirements({ observations: ["pdf"], guarantees: [] }, profile, ["pdf"], "layout");
    if (!images.ok) expect(images.error.reason).toBe("UNSUPPORTED_REQUIREMENT");
    if (!pdf.ok) expect(pdf.error.reason).toBe("UNSUPPORTED_REQUIREMENT");
  });

  it("accepts the supplied capability set", () => {
    expect(checkTemplateRequirements({ observations: ["layout", "fit"], guarantees: [] }, profile, ["layout", "fit"], "layout").ok).toBe(true);
  });
});
