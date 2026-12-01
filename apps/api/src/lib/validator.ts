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

/**
 * Validates a request target and preserves hono-openapi's middleware contract.
 * Schema failures throw before the default response can echo the submitted input.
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
        throw new ValidationError("Request validation failed");
      }
      return hook?.(result, c);
    },
    options,
  );
}
