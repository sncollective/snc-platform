import { describe, expect, it } from "vitest";

import {
  AccessDeniedError,
  ApiServerError,
  isAccessDeniedError,
  isApiServerError,
} from "../../../src/lib/errors.js";
import {
  accessDeniedErrorAdapter,
  apiServerErrorAdapter,
} from "../../../src/start.js";

describe("TanStack Start error serialization adapters", () => {
  it("round-trips ApiServerError preserving statusCode, code, and message", () => {
    const original = new ApiServerError("Creator not found", 404, "NOT_FOUND");
    expect(apiServerErrorAdapter.test(original)).toBe(true);
    expect(apiServerErrorAdapter.test(new Error("plain"))).toBe(false);

    const payload = apiServerErrorAdapter.toSerializable(original);
    const restored = apiServerErrorAdapter.fromSerializable(payload);

    expect(restored).toBeInstanceOf(ApiServerError);
    expect(isApiServerError(restored)).toBe(true);
    expect(restored.statusCode).toBe(404);
    expect(restored.code).toBe("NOT_FOUND");
    expect(restored.message).toBe("Creator not found");
  });

  it("round-trips AccessDeniedError preserving class identity and 403 statusCode", () => {
    const original = new AccessDeniedError();
    expect(accessDeniedErrorAdapter.test(original)).toBe(true);
    expect(accessDeniedErrorAdapter.test(new Error("plain"))).toBe(false);

    const payload = accessDeniedErrorAdapter.toSerializable(original);
    const restored = accessDeniedErrorAdapter.fromSerializable(payload);

    expect(restored).toBeInstanceOf(AccessDeniedError);
    expect(isAccessDeniedError(restored)).toBe(true);
    expect(restored.statusCode).toBe(403);
    expect(restored.message).toBe(original.message);
  });
});
