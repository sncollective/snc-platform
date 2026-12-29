import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Socket } from "node:net";

import { AppError, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { config } from "../config.js";

const INSTREAM_COMMAND = Buffer.from("zINSTREAM\0", "ascii");
const MAX_CHUNK_BYTES = 65_536;
const ZERO_TERMINATOR = Buffer.alloc(4);

export type ClamAvScanOutcome =
  | { readonly status: "disabled" }
  | { readonly status: "clean" }
  | { readonly status: "infected"; readonly signature: string }
  | { readonly status: "skipped_too_large"; readonly bytes: number; readonly maxBytes: number };

export interface ClamAvClientOptions {
  readonly host?: string | undefined;
  readonly port?: number;
  readonly timeoutMs?: number;
  readonly maxScanBytes?: number;
}

type ResolvedOptions = {
  readonly host: string | undefined;
  readonly port: number;
  readonly timeoutMs: number;
  readonly maxScanBytes: number;
};

const resolveOptions = (options: ClamAvClientOptions = {}): ResolvedOptions => ({
  host: options.host === undefined ? config.CLAMAV_HOST : options.host,
  port: options.port ?? config.CLAMAV_PORT,
  timeoutMs: options.timeoutMs ?? config.CLAMAV_TIMEOUT_MS,
  maxScanBytes: options.maxScanBytes ?? config.CLAMAV_MAX_SCAN_BYTES,
});

const unavailable = (): Result<never, AppError> => err(new AppError(
  "MALWARE_SCAN_UNAVAILABLE",
  "Malware scanning service is unavailable",
  503,
));

const parseReply = (reply: string): Result<ClamAvScanOutcome, AppError> => {
  const normalized = reply.replace(/[\0\r\n]+$/g, "");
  if (normalized === "stream: OK") return ok({ status: "clean" });

  const infected = /^stream:\s+(.+?)\s+FOUND$/.exec(normalized);
  if (infected?.[1]) return ok({ status: "infected", signature: infected[1] });

  if (normalized.includes("INSTREAM size limit exceeded")) {
    return err(new AppError(
      "MALWARE_SCAN_LIMIT_EXCEEDED",
      "ClamAV StreamMaxLength is smaller than CLAMAV_MAX_SCAN_BYTES",
      503,
    ));
  }
  return unavailable();
};

const writeChunk = async (socket: Socket, bytes: Uint8Array): Promise<void> => {
  await new Promise<void>((resolve, reject) => {
    // Waiting for the write callback applies backpressure before the next chunk.
    socket.write(bytes, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
};

const scanSocket = async (
  stream: AsyncIterable<Uint8Array>,
  declaredSize: number | null,
  options: ResolvedOptions,
): Promise<Result<ClamAvScanOutcome, AppError>> => {
  if (!options.host) return ok({ status: "disabled" });
  if (declaredSize !== null && declaredSize > options.maxScanBytes) {
    return ok({
      status: "skipped_too_large",
      bytes: declaredSize,
      maxBytes: options.maxScanBytes,
    });
  }

  const socket = new Socket();
  let responseBuffer = Buffer.alloc(0);
  let responseOutcome: Result<ClamAvScanOutcome, AppError> | null = null;
  let settled = false;
  let resolveResponse!: (result: Result<ClamAvScanOutcome, AppError>) => void;
  const responsePromise = new Promise<Result<ClamAvScanOutcome, AppError>>((resolve) => {
    resolveResponse = resolve;
  });
  const finish = (result: Result<ClamAvScanOutcome, AppError>): void => {
    if (settled) return;
    settled = true;
    responseOutcome = result;
    resolveResponse(result);
  };
  const timeout = setTimeout(() => {
    finish(unavailable());
    socket.destroy();
  }, options.timeoutMs);

  socket.on("data", (data: Buffer) => {
    responseBuffer = Buffer.concat([responseBuffer, data]);
    const terminator = responseBuffer.indexOf(0);
    if (terminator !== -1) {
      finish(parseReply(responseBuffer.subarray(0, terminator).toString("utf8")));
    }
  });
  socket.on("error", () => {
    // A reply received before EPIPE/ECONNRESET wins over the transport error.
    if (responseOutcome) return;
    if (responseBuffer.length > 0) {
      finish(parseReply(responseBuffer.toString("utf8")));
      return;
    }
    finish(unavailable());
  });
  socket.on("close", () => {
    if (responseOutcome) return;
    if (responseBuffer.length > 0) {
      finish(parseReply(responseBuffer.toString("utf8")));
      return;
    }
    finish(unavailable());
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => {
        socket.off("connect", onConnect);
        reject(error);
      };
      const onConnect = (): void => {
        socket.off("error", onError);
        resolve();
      };
      socket.once("error", onError);
      socket.once("connect", onConnect);
      socket.connect({ host: options.host!, port: options.port });
    });

    await writeChunk(socket, INSTREAM_COMMAND);
    let bytesRead = 0;
    for await (const input of stream) {
      if (responseOutcome) return responseOutcome;
      for (let offset = 0; offset < input.byteLength; offset += MAX_CHUNK_BYTES) {
        const chunk = input.subarray(offset, Math.min(offset + MAX_CHUNK_BYTES, input.byteLength));
        bytesRead += chunk.byteLength;
        if (bytesRead > options.maxScanBytes) {
          socket.destroy();
          return ok({
            status: "skipped_too_large",
            bytes: bytesRead,
            maxBytes: options.maxScanBytes,
          });
        }

        const header = Buffer.allocUnsafe(4);
        header.writeUInt32BE(chunk.byteLength, 0);
        try {
          await writeChunk(socket, header);
          await writeChunk(socket, chunk);
        } catch {
          // clamd may reject the stream and close before all writes finish. Its
          // buffered reply is authoritative; only a missing/invalid reply is a 503.
          socket.destroy();
          return await responsePromise;
        }
        if (responseOutcome) return responseOutcome;
      }
    }

    if (responseOutcome) return responseOutcome;
    try {
      await writeChunk(socket, ZERO_TERMINATOR);
    } catch {
      socket.destroy();
      return await responsePromise;
    }
    return await responsePromise;
  } catch {
    socket.destroy();
    return await responsePromise;
  } finally {
    clearTimeout(timeout);
    socket.destroy();
  }
};

/**
 * Scan an in-memory upload with ClamAV `zINSTREAM`. Unconfigured scanning is disabled;
 * oversized buffers are skipped without connecting, infections include their signature,
 * and configured daemon/protocol failures fail closed with a 503 AppError.
 */
export const scanBufferWithClamAv = async (
  bytes: Uint8Array,
  options?: ClamAvClientOptions,
): Promise<Result<ClamAvScanOutcome, AppError>> => {
  const resolved = resolveOptions(options);
  return scanSocket((async function* (): AsyncGenerator<Uint8Array> {
    yield bytes;
  })(), bytes.byteLength, resolved);
};

/**
 * Scan a bounded asynchronous byte stream, splitting writes into 64 KiB protocol chunks.
 * If actual bytes exceed the configured maximum, the socket is destroyed without a zero
 * terminator and the outcome is `skipped_too_large`; transport failures remain fail-closed.
 */
export const scanStreamWithClamAv = async (
  stream: AsyncIterable<Uint8Array>,
  declaredSize: number | null,
  options?: ClamAvClientOptions,
): Promise<Result<ClamAvScanOutcome, AppError>> => {
  return scanSocket(stream, declaredSize, resolveOptions(options));
};

/**
 * Scan a downloaded file without buffering it in memory. The file size is checked before
 * connecting, and streaming uses the same bounded fail-closed protocol as buffer scans.
 */
export const scanFileWithClamAv = async (
  filePath: string,
  options?: ClamAvClientOptions,
): Promise<Result<ClamAvScanOutcome, AppError>> => {
  const resolved = resolveOptions(options);
  if (!resolved.host) return ok({ status: "disabled" });

  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return unavailable();
  }
  if (size > resolved.maxScanBytes) {
    return ok({ status: "skipped_too_large", bytes: size, maxBytes: resolved.maxScanBytes });
  }

  return scanSocket(createReadStream(filePath), size, resolved);
};
