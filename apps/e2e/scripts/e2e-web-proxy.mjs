import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIRECTORY, "../../..");
const DEFAULT_NITRO_ENTRY = path.resolve(REPO_ROOT, "apps/web/.output/server/index.mjs");

/** Return whether an origin-form request URL belongs to the API rather than the web app. */
export function isApiPath(rawUrl) {
  const pathname = rawUrl.split("?", 1)[0] ?? "/";

  return pathname === "/api"
    || pathname.startsWith("/api/")
    || pathname === "/uploads"
    || pathname.startsWith("/uploads/");
}

function targetFor(rawUrl, apiUrl, webUrl) {
  const baseUrl = isApiPath(rawUrl) ? apiUrl : webUrl;
  const target = new URL(rawUrl, baseUrl);

  if (target.protocol !== "http:") {
    throw new Error(`E2E proxy upstreams must use http: URLs, received ${target.protocol}`);
  }

  return target;
}

function forwardedHeaders(request) {
  return {
    ...request.headers,
    ...(request.headers.host ? { "x-forwarded-host": request.headers.host } : {}),
    "x-forwarded-proto": "http",
  };
}

/**
 * Create an HTTP server that proxies API/upload paths to the API and everything
 * else to Nitro, including raw HTTP upgrade tunnels for API WebSockets.
 */
export function createProxyServer({ apiUrl, webUrl }) {
  const parsedApiUrl = new URL(apiUrl);
  const parsedWebUrl = new URL(webUrl);
  const server = http.createServer((request, response) => {
    let target;

    try {
      target = targetFor(request.url ?? "/", parsedApiUrl, parsedWebUrl);
    } catch (error) {
      response.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      response.end(`Bad Gateway: ${error instanceof Error ? error.message : String(error)}\n`);
      return;
    }

    const upstreamRequest = http.request(target, {
      method: request.method,
      headers: forwardedHeaders(request),
    }, (upstreamResponse) => {
      response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
      upstreamResponse.on("aborted", () => {
        if (!response.destroyed) response.destroy();
      });
      upstreamResponse.on("error", () => {
        if (!response.destroyed) response.destroy();
      });
      upstreamResponse.on("close", () => {
        if (!upstreamResponse.complete && !response.writableEnded && !response.destroyed) {
          response.destroy();
        }
      });
      upstreamResponse.pipe(response);
    });

    // Destroying the client response must not surface an unhandled error event.
    response.on("error", () => upstreamRequest.destroy());
    upstreamRequest.on("error", () => {
      if (response.headersSent) {
        response.destroy();
        return;
      }

      response.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      response.end("Bad Gateway\n");
    });

    // A disconnected browser must not leave an upstream request or body stream
    // running after the proxy response has gone away.
    response.on("close", () => {
      if (!response.writableEnded) upstreamRequest.destroy();
    });
    request.on("aborted", () => upstreamRequest.destroy());
    request.on("error", () => upstreamRequest.destroy());
    request.pipe(upstreamRequest);
  });

  server.on("upgrade", (request, socket, head) => {
    let target;

    try {
      target = targetFor(request.url ?? "/", parsedApiUrl, parsedWebUrl);
    } catch {
      socket.destroy();
      return;
    }

    const port = target.port === "" ? 80 : Number(target.port);
    const upstream = net.connect(port, target.hostname);
    const closeBoth = () => {
      socket.destroy();
      upstream.destroy();
    };

    upstream.once("connect", () => {
      const rawHeaders = [];
      for (let index = 0; index < request.rawHeaders.length; index += 2) {
        const name = request.rawHeaders[index];
        const value = request.rawHeaders[index + 1];
        if (name === undefined || value === undefined) continue;
        if (["x-forwarded-host", "x-forwarded-proto"].includes(name.toLowerCase())) continue;
        rawHeaders.push(`${name}: ${value}`);
      }
      if (request.headers.host) rawHeaders.push(`x-forwarded-host: ${request.headers.host}`);
      rawHeaders.push("x-forwarded-proto: http");

      // Attach data forwarding before writing: an upgrade handler may answer
      // immediately. Explicit writes also work for Bun's upgraded node:http
      // sockets, whose pipe() can miss that first response frame.
      socket.on("data", (chunk) => {
        if (upstream.write(chunk)) return;
        socket.pause();
        upstream.once("drain", () => socket.resume());
      });
      upstream.on("data", (chunk) => {
        if (socket.write(chunk)) return;
        upstream.pause();
        socket.once("drain", () => upstream.resume());
      });
      upstream.write(
        `${request.method} ${request.url} HTTP/${request.httpVersion}\r\n${rawHeaders.join("\r\n")}\r\n\r\n`,
      );
      if (head.length > 0) upstream.write(head);
    });

    socket.on("error", closeBoth);
    upstream.on("error", closeBoth);
    socket.on("close", () => upstream.destroy());
    upstream.on("close", () => socket.destroy());
  });

  return server;
}

function requiredPort(name) {
  const rawValue = process.env[name];
  const value = Number(rawValue);

  if (!rawValue || !Number.isInteger(value) || value < 1 || value > 65_535) {
    throw new Error(`${name} must be an integer TCP port between 1 and 65535`);
  }

  return value;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForTcpPort(port, host, timeoutMilliseconds = 30_000) {
  const deadline = Date.now() + timeoutMilliseconds;

  while (Date.now() < deadline) {
    const connected = await new Promise((resolve) => {
      const socket = net.connect({ port, host });
      const finish = (result) => {
        socket.destroy();
        resolve(result);
      };

      socket.once("connect", () => finish(true));
      socket.once("error", () => finish(false));
    });

    if (connected) return;
    await delay(100);
  }

  throw new Error(`Timed out after 30s waiting for Nitro at ${host}:${port}`);
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
}

async function main() {
  const proxyPort = requiredPort("E2E_PROXY_PORT");
  const webInternalPort = requiredPort("E2E_WEB_INTERNAL_PORT");
  const apiUrl = process.env.E2E_API_URL;
  const nitroEntry = process.env.E2E_NITRO_ENTRY
    ? path.resolve(process.env.E2E_NITRO_ENTRY)
    : DEFAULT_NITRO_ENTRY;

  if (!apiUrl) throw new Error("E2E_API_URL is required (for example http://127.0.0.1:3100)");
  // Validate before spawning Nitro so a malformed upstream cannot orphan it.
  const parsedApiUrl = new URL(apiUrl);
  if (parsedApiUrl.protocol !== "http:") {
    throw new Error(`E2E proxy upstreams must use http: URLs, received ${parsedApiUrl.protocol}`);
  }
  if (!existsSync(nitroEntry)) {
    throw new Error(
      `Built Nitro entry not found at ${nitroEntry}. Build @snc/web first, or set E2E_NITRO_ENTRY.`,
    );
  }

  const nitro = spawn(process.execPath, [nitroEntry], {
    env: {
      ...process.env,
      PORT: String(webInternalPort),
      HOST: "127.0.0.1",
      API_INTERNAL_URL: apiUrl,
    },
    stdio: "inherit",
  });
  let stopping = false;
  let proxy;
  const nitroExit = new Promise((resolve) => {
    nitro.once("exit", (code, signal) => resolve({ code, signal }));
  });

  const stop = async (exitCode) => {
    if (stopping) return;
    stopping = true;
    proxy?.close();
    proxy?.closeAllConnections();
    if (nitro.exitCode === null && nitro.signalCode === null) nitro.kill("SIGTERM");

    const exited = await Promise.race([
      nitroExit.then(() => true),
      delay(3_000).then(() => false),
    ]);
    if (!exited && nitro.exitCode === null && nitro.signalCode === null) nitro.kill("SIGKILL");
    process.exit(exitCode);
  };

  process.once("SIGTERM", () => void stop(0));
  process.once("SIGINT", () => void stop(0));
  void nitroExit.then(({ code, signal }) => {
    if (stopping) return;
    console.error(`Nitro exited unexpectedly (code=${code}, signal=${signal})`);
    void stop(1);
  });

  try {
    await Promise.race([
      waitForTcpPort(webInternalPort, "127.0.0.1"),
      nitroExit.then(({ code, signal }) => {
        throw new Error(`Nitro exited before becoming ready (code=${code}, signal=${signal})`);
      }),
    ]);

    proxy = createProxyServer({ apiUrl, webUrl: `http://127.0.0.1:${webInternalPort}` });
    await listen(proxy, proxyPort);
    console.log(
      `E2E proxy listening on http://127.0.0.1:${proxyPort} (Nitro :${webInternalPort}, API ${apiUrl})`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    await stop(1);
    return;
  }

}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;
if (invokedPath === import.meta.url) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
