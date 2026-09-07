import {
  PressContentSchema,
  ReleaseOneSheetSchema,
  err,
  ok,
} from "@snc/shared";
import type { TemplateJsonValue } from "@snc/shared";

import type { TrustedTemplateInputModel } from "./template-content-binding.js";
import { TemplateArtifactError } from "./template-artifact-error.js";

const rejectedInput = (): ReturnType<typeof err<TemplateArtifactError>> =>
  err(new TemplateArtifactError("INPUT_INVALID", "Template input does not satisfy the trusted press model"));

/** The server-owned published press content validator/default provider. */
export const PRESS_CONTENT_INPUT_MODEL: TrustedTemplateInputModel = Object.freeze({
  schemaId: "press-content",
  validateAndDefault(raw: TemplateJsonValue) {
    const parsed = PressContentSchema.safeParse(raw);
    return parsed.success ? ok(parsed.data) : rejectedInput();
  },
});

/** The server-owned release one-sheet validator/default provider. */
export const PRESS_RELEASE_INPUT_MODEL: TrustedTemplateInputModel = Object.freeze({
  schemaId: "press-release",
  validateAndDefault(raw: TemplateJsonValue) {
    const parsed = ReleaseOneSheetSchema.safeParse(raw);
    return parsed.success ? ok(parsed.data) : rejectedInput();
  },
});
