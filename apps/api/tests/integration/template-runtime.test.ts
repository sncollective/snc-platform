import { execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { err, ok } from "@snc/shared";

import { createTemplateRuntime, proveTemplateRuntime } from "../../src/services/template-runtime.js";

describe("template runtime trusted containment preflight", () => {
  it("proves the effective cgroup, namespace, mount and identity boundary in Docker", async () => {
    const configured = process.env.TEMPLATE_WORKER_IMAGE_ID;
    const localTag = execFileSync("docker", ["image", "ls", "--filter", "reference=snc-template-worker:provision-*", "--format", "{{.Repository}}:{{.Tag}}"], { encoding: "utf8" }).trim().split(/\r?\n/).find(Boolean);
    const imageId = configured ?? (localTag ? execFileSync("docker", ["image", "inspect", "--format", "{{.Id}}", localTag], { encoding: "utf8" }).trim() : undefined);
    if (!imageId || !/^sha256:[a-f0-9]{64}$/.test(imageId)) throw new Error("Containment prerequisite unavailable: build the digest-pinned template worker and set TEMPLATE_WORKER_IMAGE_ID");
    const jobRoot = join(tmpdir(), `snc-template-runtime-integration-${process.pid}`);
    await mkdir(jobRoot, { recursive: true, mode: 0o700 });
    try {
      const result = await proveTemplateRuntime({ imageRef: { kind: "local-image-id", imageId }, jobRoot, deploymentId: "integration" });
      if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
      expect(result.value.imageId).toBe(imageId);
      expect(result.value.profile.id).toBe("typst-docker-cgroup2");
      expect(result.value.checks.length).toBeGreaterThan(10);
      expect(result.value.checks.every((check) => check.passed)).toBe(true);
      expect(result.value.checks.map((check) => check.id)).toEqual(expect.arrayContaining([
        "cgroup2-cpu-max", "cgroup2-memory-max", "cgroup2-swap-disabled", "cgroup2-pids-max",
        "nonroot-identity", "readonly-input", "readonly-root", "network-none", "no-new-privileges", "cap-drop-all",
      ]));
    } finally {
      await rm(jobRoot, { recursive: true, force: true });
    }
  }, 120_000);

  it("runs one cold controller attempt and preserves a bounded worker failure capture", async () => {
    const localTag = execFileSync("docker", ["image", "ls", "--filter", "reference=snc-template-worker:provision-*", "--format", "{{.Repository}}:{{.Tag}}"], { encoding: "utf8" }).trim().split(/\r?\n/).find(Boolean);
    const imageId = process.env.TEMPLATE_WORKER_IMAGE_ID ?? (localTag ? execFileSync("docker", ["image", "inspect", "--format", "{{.Id}}", localTag], { encoding: "utf8" }).trim() : undefined);
    if (!imageId || !/^sha256:[a-f0-9]{64}$/.test(imageId)) throw new Error("Containment prerequisite unavailable: build the digest-pinned template worker");
    const jobRoot = join(tmpdir(), `snc-template-runtime-execute-${process.pid}`);
    await mkdir(jobRoot, { recursive: true, mode: 0o700 });
    const bytes = new TextEncoder().encode("# checkpoint source\\n");
    const digest = (await import("node:crypto")).createHash("sha256").update(bytes).digest("hex");
    const asset = { id: "source", path: "source.typ", kind: "source" as const, sha256: digest, byteLength: bytes.byteLength, provenance: { origin: "test", revision: null, license: "test", redistribution: "allowed" as const, embedding: "allowed" as const } };
    const snapshot = { assets: [asset], digest, readAsset: (id: string) => id === asset.id ? ok(bytes) : err(new Error("missing")) };
    const admitted = { descriptor: {} as never, digest, approval: { digest, approvedBy: "test", approvedAt: new Date().toISOString() }, assetSnapshot: snapshot, readAsset: snapshot.readAsset } as never;
    try {
      const runtimeResult = await createTemplateRuntime({ imageRef: { kind: "local-image-id", imageId }, jobRoot, deploymentId: "integration-execute" });
      if (!runtimeResult.ok) throw new Error(`${runtimeResult.error.code}: ${runtimeResult.error.message}`);
      const input = { jobId: "job-1", variantId: "variant-1", mode: "layout" as const, page: { widthIn: 8.5, heightIn: 11, insetPt: 36 }, dataJson: "{}", requirements: { observations: [], guarantees: [] } };
      const firstPromise = runtimeResult.value.execute(input, admitted);
      // Reservation happens synchronously before staging's first await; the
      // second call cannot collide with the deterministic Docker slot.
      const second = await runtimeResult.value.execute({ ...input, jobId: "job-2" }, admitted);
      expect(second.ok).toBe(false);
      if (!second.ok) expect(second.error.error.reason).toBe("ADAPTER_UNAVAILABLE");
      const closePromise = runtimeResult.value.close();
      const result = await firstPromise;
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.error.reason).toBe("ADAPTER_UNAVAILABLE");
        expect(result.error.capture?.pdfBytes).toBeNull();
      }
      // close() coordinates with the in-flight attempt rather than marking the
      // handle closed while staging/cleanup still owns the slot.
      expect((await closePromise).ok).toBe(true);
    } finally {
      await rm(jobRoot, { recursive: true, force: true });
    }
  }, 180_000);
});
