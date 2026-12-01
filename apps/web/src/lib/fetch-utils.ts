import { ApiServerError } from "./errors.js";

type ApiErrorDetails = {
  readonly message: string;
  readonly code: string | undefined;
};

async function readApiError(response: Response): Promise<ApiErrorDetails> {
  const body = await response.json().catch(() => null);
  const error = (body as {
    error?: { message?: string; code?: string };
  } | null)?.error;
  return {
    message: error?.message ?? response.statusText,
    code: error?.code,
  };
}

/**
 * Extracts the error message from a non-OK response.
 * Tries to parse JSON body for `error.message`, falls back to `statusText`.
 */
export async function extractErrorMessage(response: Response): Promise<string> {
  return (await readApiError(response)).message;
}

/**
 * Throws an ApiServerError if the response is not OK.
 * Preserves the error message, code and HTTP status from the response body.
 */
export async function throwIfNotOk(response: Response): Promise<void> {
  if (!response.ok) {
    const { message, code } = await readApiError(response);
    throw new ApiServerError(message, response.status, code);
  }
}

/** GET with optional query params. Always sends session cookie. */
export async function apiGet<T>(
  endpoint: string,
  params?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<T> {
  let url = endpoint;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) searchParams.set(key, String(value));
    }
    const qs = searchParams.toString();
    if (qs) {
      url = `${endpoint}?${qs}`;
    }
  }
  const response = await fetch(url, { credentials: "include", ...(signal != null && { signal }) });
  await throwIfNotOk(response);
  return (await response.json()) as T;
}

/** POST with FormData body (multipart). Always sends session cookie. */
export async function apiUpload<T>(
  endpoint: string,
  formData: FormData,
): Promise<T> {
  const response = await fetch(endpoint, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  await throwIfNotOk(response);
  return (await response.json()) as T;
}

/** POST/PATCH/DELETE with JSON body. Always sends session cookie. */
export async function apiMutate<T>(
  endpoint: string,
  options: { method?: string; body?: unknown },
): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? "POST",
    credentials: "include",
    headers: options.body !== undefined
      ? { "Content-Type": "application/json" }
      : {},
  };
  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }
  const response = await fetch(endpoint, init);
  await throwIfNotOk(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
