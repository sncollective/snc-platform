import type { Hook } from "@hono/standard-validator";
import type {
  Env,
  Input,
  MiddlewareHandler,
  ValidationTargets,
} from "hono";
import { validator as openApiValidator } from "hono-openapi";
import type { ResolverReturnType } from "hono-openapi";

import { ValidationError } from "@snc/shared";

type OpenApiSchema = Parameters<typeof openApiValidator>[1];
type InferInput<Schema extends OpenApiSchema> = NonNullable<
  Schema["~standard"]["types"]
>["input"];
type InferOutput<Schema extends OpenApiSchema> = NonNullable<
  Schema["~standard"]["types"]
>["output"];
type HasUndefined<T> = undefined extends T ? true : false;

const SAFE_ISSUE_MESSAGES: Readonly<Record<string, string>> = {
  invalid_type: "Invalid type",
  invalid_value: "Invalid value",
  too_big: "Value is too large",
  too_small: "Value is too small",
  invalid_format: "Invalid format",
  not_multiple_of: "Invalid multiple",
  unrecognized_keys: "Unrecognized field",
  invalid_key: "Invalid key",
  invalid_element: "Invalid value",
  invalid_union: "Invalid value",
  custom: "Invalid value",
};

// Standard Schema messages are arbitrary and custom validations can quote input.
const safeIssueMessage = (issue: unknown): string => {
  if (typeof issue !== "object" || issue === null || !("code" in issue)) {
    return "Invalid value";
  }
  return typeof issue.code === "string"
    ? (SAFE_ISSUE_MESSAGES[issue.code] ?? "Invalid value")
    : "Invalid value";
};

/**
 * Validates a request target and preserves hono-openapi's middleware contract.
 * Schema failures throw with field paths and input-safe messages before the
 * default response can echo the submitted input.
 *
 * @throws {ValidationError} When request validation fails.
 */
export function validator<
  Schema extends OpenApiSchema,
  Target extends keyof ValidationTargets,
  E extends Env,
  P extends string,
  In = InferInput<Schema>,
  Out = InferOutput<Schema>,
  I extends Input = {
    in: HasUndefined<In> extends true ? {
      [K in Target]?: In extends ValidationTargets[K] ? In : {
        [K2 in keyof In]?: ValidationTargets[K][K2];
      };
    } : {
      [K in Target]: In extends ValidationTargets[K] ? In : {
        [K2 in keyof In]: ValidationTargets[K][K2];
      };
    };
    out: { [K in Target]: Out };
  },
  V extends I = I,
>(
  target: Target,
  schema: Schema,
  hook?: Hook<InferOutput<Schema>, E, P, Target>,
  options?: ResolverReturnType["options"],
): MiddlewareHandler<E, P, V> {
  return openApiValidator<Schema, Target, E, P, In, Out, I, V>(
    target,
    schema,
    (result, c) => {
      if (!result.success) {
        const details = result.error.map((issue) => ({
          path: (issue.path ?? []).map((segment) => {
            const key = typeof segment === "object" && segment !== null
              ? segment.key
              : segment;
            return typeof key === "number" ? key : String(key);
          }),
          message: safeIssueMessage(issue),
        }));
        throw new ValidationError("Request validation failed", details);
      }
      return hook?.(result, c);
    },
    options,
  );
}
