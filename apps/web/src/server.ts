import type { Register } from "@tanstack/react-router";
import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import type { RequestHandler } from "@tanstack/react-start/server";

import { isAccessDeniedError } from "./lib/errors.js";

const toForbiddenResponse = (response: Response): Response =>
  response.status === 403
    ? response
    : new Response(response.body, {
        status: 403,
        statusText: "Forbidden",
        headers: response.headers,
      });

const fetch = createStartHandler(async (ctx) => {
  const result = await defaultStreamHandler(ctx);
  const hasAccessDenied = ctx.router.state.matches.some(
    (match) => match.status === "error" && isAccessDeniedError(match.error),
  );
  if (!hasAccessDenied) return result;
  return result instanceof Response
    ? toForbiddenResponse(result)
    : { ...result, response: toForbiddenResponse(result.response) };
});

export type ServerEntry = { fetch: RequestHandler<Register> };

export default {
  async fetch(...args: Parameters<RequestHandler<Register>>) {
    return await fetch(...args);
  },
} satisfies ServerEntry;
