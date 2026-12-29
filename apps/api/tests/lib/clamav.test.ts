import { createServer } from "node:net";
import type { Server, Socket } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  scanBufferWithClamAv,
  scanFileWithClamAv,
  scanStreamWithClamAv,
} from "../../src/lib/clamav.js";

const running: Array<{ server: Server; sockets: Set<Socket> }> = [];

const startServer = async (
  onConnection: (socket: Socket, state: { received: Buffer[] }) => void,
) => {
  const sockets = new Set<Socket>();
  const state = { received: [] as Buffer[] };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("data", (data) => state.received.push(data));
    onConnection(socket, state);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test server address");
  const handle = { server, sockets };
  running.push(handle);
  return { port: address.port, state };
};

const stopServers = async (): Promise<void> => {
  await Promise.all(running.splice(0).map(async ({ server, sockets }) => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }));
};

afterEach(stopServers);

const options = (port: number, overrides = {}) => ({
  host: "127.0.0.1",
  port,
  timeoutMs: 1_000,
  maxScanBytes: 1024 * 1024,
  ...overrides,
});

describe("ClamAV zINSTREAM client", () => {
  it("splits a large buffer into length-prefixed 64 KiB chunks and reports clean", async () => {
    const { port, state } = await startServer((socket, received) => {
      socket.on("data", () => {
        if (Buffer.concat(received.received).subarray(-4).equals(Buffer.alloc(4))) {
          socket.end("stream: OK\0");
        }
      });
    });

    const result = await scanBufferWithClamAv(
      new Uint8Array(150_000).fill(0x61),
      options(port),
    );

    expect(result).toEqual({ ok: true, value: { status: "clean" } });
    const received = Buffer.concat(state.received);
    expect(received.subarray(0, 10)).toEqual(Buffer.from("zINSTREAM\0"));
    expect(received.readUInt32BE(10)).toBe(65_536);
    expect(received.subarray(-4)).toEqual(Buffer.alloc(4));
  });

  it("returns the exact signature for an infected reply", async () => {
    const { port } = await startServer((socket) => {
      socket.on("data", () => socket.end("stream: Eicar-Test-Signature FOUND\0"));
    });

    const result = await scanBufferWithClamAv(new Uint8Array([1, 2, 3]), options(port));

    expect(result).toEqual({
      ok: true,
      value: { status: "infected", signature: "Eicar-Test-Signature" },
    });
  });

  it.each(["end", "destroy"] as const)(
    "resolves a backpressured 5 MiB scan on an early infected reply and socket.%s",
    async (closeMode) => {
      const { port } = await startServer((socket) => {
        socket.once("data", () => {
          const reply = "stream: Eicar-Test-Signature FOUND\0";
          if (closeMode === "end") socket.end(reply);
          else socket.write(reply, () => socket.destroy());
        });
      });
      const bytes = new Uint8Array(5 * 1024 * 1024).fill(0x62);
      const startedAt = performance.now();

      const result = await scanBufferWithClamAv(bytes, options(port, {
        timeoutMs: 500,
        maxScanBytes: bytes.byteLength,
      }));

      expect(performance.now() - startedAt).toBeLessThan(2_000);
      expect(result).toEqual({
        ok: true,
        value: { status: "infected", signature: "Eicar-Test-Signature" },
      });
    },
  );

  it.each(["end", "destroy"] as const)(
    "resolves a backpressured 5 MiB scan on an early limit reply and socket.%s",
    async (closeMode) => {
      const { port } = await startServer((socket) => {
        socket.once("data", () => {
          const reply = "stream: INSTREAM size limit exceeded. ERROR\0";
          if (closeMode === "end") socket.end(reply);
          else socket.write(reply, () => socket.destroy());
        });
      });
      const bytes = new Uint8Array(5 * 1024 * 1024).fill(0x62);
      const startedAt = performance.now();

      const result = await scanBufferWithClamAv(bytes, options(port, {
        timeoutMs: 500,
        maxScanBytes: bytes.byteLength,
      }));

      expect(performance.now() - startedAt).toBeLessThan(2_000);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.code).toBe("MALWARE_SCAN_LIMIT_EXCEEDED");
      expect(result.error.statusCode).toBe(503);
    },
  );

  it("skips a declared oversized buffer without opening a connection", async () => {
    let connections = 0;
    const { port } = await startServer(() => {
      connections += 1;
    });

    const result = await scanBufferWithClamAv(
      new Uint8Array(5),
      options(port, { maxScanBytes: 4 }),
    );

    expect(result).toEqual({
      ok: true,
      value: { status: "skipped_too_large", bytes: 5, maxBytes: 4 },
    });
    expect(connections).toBe(0);
  });

  it("aborts an undeclared oversized stream without sending the zero terminator", async () => {
    const { port, state } = await startServer(() => undefined);
    const stream = (async function* () {
      yield new Uint8Array(3).fill(0x61);
      yield new Uint8Array(3).fill(0x62);
    })();

    const result = await scanStreamWithClamAv(stream, null, options(port, { maxScanBytes: 4 }));

    expect(result).toEqual({
      ok: true,
      value: { status: "skipped_too_large", bytes: 6, maxBytes: 4 },
    });
    await vi.waitFor(() => {
      expect(state.received.length).toBeGreaterThan(0);
    });
    const received = Buffer.concat(state.received);
    expect(received.subarray(-4)).not.toEqual(Buffer.alloc(4));
  });

  it("distinguishes a clamd StreamMaxLength mismatch from daemon unavailability", async () => {
    const { port } = await startServer((socket) => {
      socket.on("data", () => socket.end("1: INSTREAM size limit exceeded\0"));
    });

    const result = await scanBufferWithClamAv(new Uint8Array([1]), options(port));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("MALWARE_SCAN_LIMIT_EXCEEDED");
    expect(result.error.statusCode).toBe(503);
  });

  it("fails closed with 503 for a garbage daemon reply", async () => {
    const { port } = await startServer((socket) => {
      socket.on("data", () => socket.end("unexpected reply\0"));
    });

    const result = await scanBufferWithClamAv(new Uint8Array([1]), options(port));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("MALWARE_SCAN_UNAVAILABLE");
    expect(result.error.statusCode).toBe(503);
  });

  it("fails closed with 503 when the daemon does not reply before the timeout", async () => {
    const { port } = await startServer(() => undefined);

    const result = await scanBufferWithClamAv(
      new Uint8Array([1]),
      options(port, { timeoutMs: 25 }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("MALWARE_SCAN_UNAVAILABLE");
  });

  it("fails closed with 503 when the daemon connection is refused", async () => {
    const { port } = await startServer(() => undefined);
    await stopServers();

    const result = await scanBufferWithClamAv(new Uint8Array([1]), options(port));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("MALWARE_SCAN_UNAVAILABLE");
  });

  it("is a complete no-op when no daemon host is configured", async () => {
    const result = await scanBufferWithClamAv(new Uint8Array([1]), {
      host: "",
      maxScanBytes: 1,
    });

    expect(result).toEqual({ ok: true, value: { status: "disabled" } });
  });

  it("uses the file size to skip a file scan without connecting", async () => {
    const result = await scanFileWithClamAv("/definitely/not/present", {
      host: "",
    });

    expect(result).toEqual({ ok: true, value: { status: "disabled" } });
  });
});
