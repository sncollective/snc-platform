import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { validator } from "../../src/lib/validator.js";
import { errorHandler } from "../../src/middleware/error-handler.js";

describe("request validator", () => {
  it("returns field details without exposing input-bearing custom messages", async () => {
    const schema = z.object({
      secret: z.string().superRefine((value, context) => {
        context.addIssue({ code: "custom", message: `Rejected ${value}` });
      }),
    });
    const app = new Hono();
    app.onError(errorHandler);
    app.post("/test", validator("json", schema), (c) => c.json({ ok: true }));

    const res = await app.request("/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: "submitted-secret" }),
    });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toStrictEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ path: ["secret"], message: "Invalid value" }],
      },
    });
    expect(JSON.stringify(body)).not.toContain("submitted-secret");
  });

  it("returns 400 VALIDATION_ERROR for a malformed JSON request body", async () => {
    const schema = z.object({ name: z.string() });
    const app = new Hono();
    app.onError(errorHandler);
    app.post("/test", validator("json", schema), (c) => c.json({ ok: true }));

    const res = await app.request("/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-valid-json",
    });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toStrictEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Malformed JSON in request body",
      },
    });
  });
});
