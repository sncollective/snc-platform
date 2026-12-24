import { afterEach, describe, expect, it } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import http from "node:http";
import net, { type Socket } from "node:net";
import { createProxyServer, isApiPath } from "../../../apps/e2e/scripts/e2e-web-proxy.mjs";

type TestServer = http.Server | net.Server;

const servers: TestServer[] = [];
const sockets: Socket[] = [];
const children: ChildProcess[] = [];

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  await Promise.all(children.splice(0).map((child) => new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
  })));
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    (server as http.Server).closeAllConnections?.();
  })));
});

async function listen(server: TestServer): Promise<number> {
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Expected a TCP address");
  return address.port;
}

function origin(port: number): string {
  return `http://127.0.0.1:${port}`;
}

/** Run the upgrade tunnel under Node, the runtime used by Playwright's webServer command. */
async function listenNodeProxy(apiUrl: string, webUrl: string): Promise<number> {
  const moduleUrl = new URL("../../../apps/e2e/scripts/e2e-web-proxy.mjs", import.meta.url).href;
  const child = spawn("node", ["--input-type=module", "--eval", `
    import { createProxyServer } from ${JSON.stringify(moduleUrl)};
    const server = createProxyServer({ apiUrl: process.env.API_URL, webUrl: process.env.WEB_URL });
    server.listen(0, "127.0.0.1", () => console.log(server.address().port));
  `], {
    env: { ...process.env, API_URL: apiUrl, WEB_URL: webUrl },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);

  return await new Promise<number>((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => reject(new Error(`Node proxy startup timed out: ${stderr}`)), 2_000);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
      const port = Number(stdout.trim());
      if (!Number.isInteger(port) || port <= 0) return;
      clearTimeout(timeout);
      resolve(port);
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Node proxy exited during startup (${code}): ${stderr}`));
    });
  });
}

async function readRequestBody(request: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

describe("isApiPath", () => {
  it.each([
    ["/api", true],
    ["/api/me", true],
    ["/api/chat/ws?foo=1", true],
    ["/uploads", true],
    ["/uploads/img.jpg", true],
    ["/apis", false],
    ["/uploadss", false],
    ["/", false],
    ["/creators/sam", false],
  ])("classifies %s", (rawUrl, expected) => {
    expect(isApiPath(rawUrl)).toBe(expected);
  });
});

describe("createProxyServer", () => {
  it("streams API requests and preserves status, cookies, forwarding headers, and query strings", async () => {
    const api = http.createServer(async (request, response) => {
      const body = await readRequestBody(request);
      response.writeHead(403, {
        "content-type": "application/json",
        "set-cookie": ["first=one; Path=/", "second=two; HttpOnly"],
      });
      response.end(JSON.stringify({
        method: request.method,
        url: request.url,
        body,
        host: request.headers.host,
        forwardedHost: request.headers["x-forwarded-host"],
        forwardedProto: request.headers["x-forwarded-proto"],
      }));
    });
    const web = http.createServer((_request, response) => response.end("web"));
    const apiPort = await listen(api);
    const webPort = await listen(web);
    const proxyPort = await listen(createProxyServer({
      apiUrl: origin(apiPort),
      webUrl: origin(webPort),
    }));

    const response = await fetch(`${origin(proxyPort)}/api/ping?a=1`, {
      method: "POST",
      body: "request-body",
    });

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([
      "first=one; Path=/",
      "second=two; HttpOnly",
    ]);
    expect(await response.json()).toEqual({
      method: "POST",
      url: "/api/ping?a=1",
      body: "request-body",
      host: `127.0.0.1:${proxyPort}`,
      forwardedHost: `127.0.0.1:${proxyPort}`,
      forwardedProto: "http",
    });
  });

  it("routes uploads to the API and other paths to the web server", async () => {
    const api = http.createServer((request, response) => {
      response.end(`api:${request.url}`);
    });
    const web = http.createServer((request, response) => {
      response.end(`web:${request.url}`);
    });
    const apiPort = await listen(api);
    const webPort = await listen(web);
    const proxyPort = await listen(createProxyServer({
      apiUrl: origin(apiPort),
      webUrl: origin(webPort),
    }));

    expect(await (await fetch(`${origin(proxyPort)}/uploads/avatar.jpg`)).text())
      .toBe("api:/uploads/avatar.jpg");
    expect(await (await fetch(`${origin(proxyPort)}/about`)).text()).toBe("web:/about");
  });

  it("returns 502 when an upstream connection is refused", async () => {
    const web = http.createServer((_request, response) => response.end("web"));
    const webPort = await listen(web);
    const proxyPort = await listen(createProxyServer({
      apiUrl: "http://127.0.0.1:1",
      webUrl: origin(webPort),
    }));

    const response = await fetch(`${origin(proxyPort)}/api/refused`);

    expect(response.status).toBe(502);
    expect(await response.text()).toBe("Bad Gateway\n");
  });

  it("terminates the client when an upstream disconnects before content-length completes", async () => {
    const api = net.createServer((socket) => {
      socket.once("data", () => {
        socket.write(
          "HTTP/1.1 200 OK\r\nContent-Length: 1000\r\nConnection: keep-alive\r\n\r\npartial",
        );
        socket.destroy();
      });
    });
    const web = http.createServer((_request, response) => response.end("web"));
    const apiPort = await listen(api);
    const webPort = await listen(web);
    const proxyPort = await listenNodeProxy(origin(apiPort), origin(webPort));

    const outcome = await Promise.race([
      fetch(`${origin(proxyPort)}/api/partial`).then(async (response) => {
        expect(response.status).toBe(200);
        await response.text();
        return "completed";
      }).catch((error: unknown) => `error:${error instanceof Error ? error.message : String(error)}`),
      Bun.sleep(2_000).then(() => "timeout"),
    ]);

    expect(outcome).not.toBe("timeout");
    expect(outcome).not.toBe("completed");
    expect(outcome).toStartWith("error:");
  });

  it("tunnels API upgrade frames in both directions", async () => {
    // Raw TCP avoids a Bun 1.3 node:http mock-server upgrade defect: its 101
    // response never reaches even a direct client. The proxy itself remains
    // node:http, exactly as it is when launched by Playwright under Node.
    const api = net.createServer((socket) => {
      let upgraded = false;
      let requestBytes = Buffer.alloc(0);
      socket.on("data", (chunk) => {
        if (upgraded) {
          socket.write(chunk);
          return;
        }

        requestBytes = Buffer.concat([requestBytes, chunk]);
        const requestText = requestBytes.toString("utf8");
        const headerEnd = requestText.indexOf("\r\n\r\n");
        if (headerEnd === -1) return;
        expect(requestText).toStartWith("GET /api/chat/ws HTTP/1.1\r\n");
        expect(requestText).toContain("x-forwarded-proto: http\r\n");
        upgraded = true;
        socket.write(
          "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: e2e-test\r\n\r\n",
        );
        const earlyFrame = requestBytes.subarray(headerEnd + 4);
        if (earlyFrame.length > 0) socket.write(earlyFrame);
      });
    });
    const web = http.createServer((_request, response) => response.end("web"));
    const apiPort = await listen(api);
    const webPort = await listen(web);
    const proxyPort = await listenNodeProxy(origin(apiPort), origin(webPort));

    const client = net.connect(proxyPort, "127.0.0.1");
    sockets.push(client);
    let received = Buffer.alloc(0);
    client.on("data", (chunk) => {
      received = Buffer.concat([received, chunk]);
    });

    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("error", reject);
    });
    client.write(
      `GET /api/chat/ws HTTP/1.1\r\nHost: 127.0.0.1:${proxyPort}\r\nConnection: Upgrade\r\nUpgrade: e2e-test\r\n\r\n`,
    );

    const deadline = Date.now() + 2_000;
    while (!received.toString("utf8").includes("\r\n\r\n")) {
      if (Date.now() >= deadline) throw new Error("Timed out waiting for the upgrade response");
      await Bun.sleep(5);
    }
    expect(received.toString("utf8")).toContain("HTTP/1.1 101 Switching Protocols");

    received = Buffer.alloc(0);
    client.write("client-to-api-and-back");
    while (!received.toString("utf8").includes("client-to-api-and-back")) {
      if (Date.now() >= deadline) throw new Error("Timed out waiting for the echoed upgrade frame");
      await Bun.sleep(5);
    }
    expect(received.toString("utf8")).toBe("client-to-api-and-back");
  });

  it("forwards upgrade head bytes pipelined with the request headers", async () => {
    let resolveHead!: (head: string) => void;
    const headReceived = new Promise<string>((resolve) => {
      resolveHead = resolve;
    });
    const api = net.createServer((socket) => {
      let upgraded = false;
      let requestBytes = Buffer.alloc(0);
      socket.on("data", (chunk) => {
        requestBytes = Buffer.concat([requestBytes, chunk]);
        const headerEnd = requestBytes.indexOf("\r\n\r\n");
        if (headerEnd === -1) return;
        if (!upgraded) {
          upgraded = true;
          socket.write(
            "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: e2e-test\r\n\r\n",
          );
        }
        const head = requestBytes.subarray(headerEnd + 4).toString("utf8");
        if (head.length > 0) resolveHead(head);
      });
    });
    const web = http.createServer((_request, response) => response.end("web"));
    const apiPort = await listen(api);
    const webPort = await listen(web);
    const proxyPort = await listenNodeProxy(origin(apiPort), origin(webPort));
    const client = net.connect(proxyPort, "127.0.0.1");
    sockets.push(client);

    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("error", reject);
    });
    client.write(
      `GET /api/chat/ws HTTP/1.1\r\nHost: 127.0.0.1:${proxyPort}\r\nConnection: Upgrade\r\nUpgrade: e2e-test\r\n\r\npipelined-upgrade-head`,
    );

    const outcome = await Promise.race([
      headReceived,
      Bun.sleep(2_000).then(() => "timeout"),
    ]);
    expect(outcome).toBe("pipelined-upgrade-head");
  });
});
