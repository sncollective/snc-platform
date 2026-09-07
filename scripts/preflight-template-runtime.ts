import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

import { proveTemplateRuntime } from "../apps/api/src/services/template-runtime.js";
import type { TemplateRuntimeConfig } from "../apps/api/src/services/template-worker-protocol.js";

const valueFor = (name: string): string | undefined => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

const main = async (): Promise<void> => {
  const imageId = valueFor("--image-id") ?? process.env.TEMPLATE_WORKER_IMAGE_ID;
  const repositoryDigest = valueFor("--repository-digest") ?? process.env.TEMPLATE_WORKER_REPOSITORY_DIGEST;
  const jobRoot = resolve(valueFor("--job-root") ?? process.env.TEMPLATE_WORKER_JOB_ROOT ?? "/var/lib/snc/template-runtime");
  const deploymentId = valueFor("--deployment-id") ?? process.env.TEMPLATE_WORKER_DEPLOYMENT_ID ?? "preflight";
  const imageRef = imageId
    ? { kind: "local-image-id" as const, imageId }
    : repositoryDigest
      ? { kind: "repository-digest" as const, reference: repositoryDigest }
      : null;
  if (!imageRef) throw new Error("Pass --image-id or --repository-digest; mutable tags are not accepted");
  await mkdir(jobRoot, { recursive: true, mode: 0o700 });
  const config: TemplateRuntimeConfig = { imageRef, jobRoot, deploymentId };
  const result = await proveTemplateRuntime(config);
  if (!result.ok) {
    process.stderr.write(`${result.error.code}: ${result.error.message}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`${JSON.stringify(result.value, null, 2)}\n`);
};

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Template runtime preflight failed"}\n`);
  process.exitCode = 1;
});
