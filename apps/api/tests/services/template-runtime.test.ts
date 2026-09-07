import { describe, expect, it } from "vitest";

import { TEMPLATE_RUNTIME_PROFILE, templateRuntimeProfile } from "../../src/services/template-runtime.js";
import {
  TemplatePageRequestSchema,
  TemplateRuntimeConfigSchema,
  TemplateRuntimeImageReferenceSchema,
  TemplateRuntimeProofSchema,
  TemplateWorkerFrameHeaderSchema,
  TemplateWorkerInputSchema,
} from "../../src/services/template-worker-protocol.js";

const imageId = `sha256:${"a".repeat(64)}`;
const repository = `ghcr.io/snc/template-render@sha256:${"b".repeat(64)}`;

describe("contained template runtime protocol", () => {
  it("accepts local config IDs without requiring repository metadata", () => {
    expect(TemplateRuntimeImageReferenceSchema.safeParse({ kind: "local-image-id", imageId }).success).toBe(true);
    expect(TemplateRuntimeConfigSchema.safeParse({ imageRef: { kind: "local-image-id", imageId }, jobRoot: "/var/lib/snc/template-runtime", deploymentId: "production" }).success).toBe(true);
  });

  it("accepts repository digests but rejects mutable tags and digest mismatches", () => {
    expect(TemplateRuntimeImageReferenceSchema.safeParse({ kind: "repository-digest", reference: repository }).success).toBe(true);
    expect(TemplateRuntimeImageReferenceSchema.safeParse({ kind: "repository-digest", reference: "ghcr.io/snc/template-render:latest" }).success).toBe(false);
    expect(TemplateRuntimeImageReferenceSchema.safeParse({ kind: "local-image-id", imageId: `sha256:${"A".repeat(64)}` }).success).toBe(false);
    expect(TemplateRuntimeImageReferenceSchema.safeParse({ kind: "repository-digest", reference: `ghcr.io/snc/template-render@sha256:${"c".repeat(63)}` }).success).toBe(false);
  });

  it("bounds page and worker input before a container can be created", () => {
    expect(TemplatePageRequestSchema.safeParse({ widthIn: 8.5, heightIn: 11, insetPt: 36 }).success).toBe(true);
    expect(TemplatePageRequestSchema.safeParse({ widthIn: 0, heightIn: 11, insetPt: 36 }).success).toBe(false);
    expect(TemplatePageRequestSchema.safeParse({ widthIn: 1, heightIn: 1, insetPt: 36 }).success).toBe(false);
    const base = { jobId: "job-1", variantId: "variant-1", mode: "layout" as const, page: { widthIn: 8.5, heightIn: 11, insetPt: 36 }, requirements: { observations: [], guarantees: [] } };
    expect(TemplateWorkerInputSchema.safeParse({ ...base, dataJson: "{}" }).success).toBe(true);
    expect(TemplateWorkerInputSchema.safeParse({ ...base, dataJson: "x".repeat(1024 * 1024 + 1) }).success).toBe(false);
  });

  it("keeps the profile fixed and proof receipts strict", () => {
    expect(templateRuntimeProfile()).toEqual(TEMPLATE_RUNTIME_PROFILE);
    expect(TEMPLATE_RUNTIME_PROFILE.id).toBe("typst-docker-cgroup2");
    expect(TEMPLATE_RUNTIME_PROFILE.limits.cpuMs).toBeNull();
    expect(TEMPLATE_RUNTIME_PROFILE.limits.cpuQuota).toEqual({ quotaMicros: 100_000, periodMicros: 100_000 });
    expect(TemplateRuntimeProofSchema.safeParse({ imageId, daemonId: "daemon", daemonVersion: "29.7.1", kernelRelease: "6.12", architecture: "amd64", profile: TEMPLATE_RUNTIME_PROFILE, checks: [{ id: "cgroup2", passed: true, evidence: "observed" }], checkedAt: new Date().toISOString() }).success).toBe(true);
  });

  it("rejects an unbounded or malformed wire frame", () => {
    expect(TemplateWorkerFrameHeaderSchema.safeParse({ status: "ok", jobId: "job", engineVersion: "0.14.2", renderInputSha256: "bad", observations: {}, runtime: {}, failure: null, pdfByteLength: 0 }).success).toBe(false);
  });
});
