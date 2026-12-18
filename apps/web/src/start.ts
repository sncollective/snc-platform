import { createSerializationAdapter } from "@tanstack/react-router";
import { createStart } from "@tanstack/react-start";

import { AccessDeniedError, ApiServerError } from "./lib/errors.js";

/** Preserves ApiServerError statusCode and code across TanStack Start RPC and SSR boundaries. */
export const apiServerErrorAdapter = createSerializationAdapter({
  key: "snc/api-server-error",
  test: (value): value is ApiServerError => value instanceof ApiServerError,
  toSerializable: (error) => ({
    message: error.message,
    statusCode: error.statusCode,
    ...(error.code !== undefined ? { code: error.code } : {}),
  }),
  fromSerializable: (data) =>
    new ApiServerError(data.message, data.statusCode, data.code),
});

/** Preserves AccessDeniedError across TanStack Start SSR dehydration and RPC boundaries. */
export const accessDeniedErrorAdapter = createSerializationAdapter({
  key: "snc/access-denied-error",
  test: (value): value is AccessDeniedError => value instanceof AccessDeniedError,
  toSerializable: (error) => ({ message: error.message }),
  fromSerializable: (data) => new AccessDeniedError(data.message),
});

export const startInstance = createStart(() => ({
  serializationAdapters: [apiServerErrorAdapter, accessDeniedErrorAdapter],
}));
