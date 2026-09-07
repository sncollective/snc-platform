import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PRESS_PRIMITIVES, projectPressPrimitivesToCss } from "../packages/shared/src/press-primitives.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = resolve(projectRoot, "apps/web/src/styles/tokens/generated/press-primitives.css");

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, projectPressPrimitivesToCss(PRESS_PRIMITIVES).text, "utf8");
