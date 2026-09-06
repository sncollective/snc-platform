const mode = process.env.FAKE_WORKER_MODE ?? "absent-receipt";
if (mode === "ready-stall") {
  process.once("SIGTERM", () => undefined);
  process.stdout.write(JSON.stringify({ kind: "READY", engineVersion: "0.14.2" }) + "\n");
  setInterval(() => undefined, 25);
} else if (mode === "init-fatal-ignore-term") {
  process.once("SIGTERM", () => undefined);
  process.stdout.write(JSON.stringify({ kind: "fatal", error: "synthetic initialization failure" }) + "\n");
  setInterval(() => undefined, 25);
} else if (mode === "crash-after-ready") {
  process.stdout.write(JSON.stringify({ kind: "ready", engineVersion: "0.14.2" }) + "\n");
  setTimeout(() => process.exit(37), 25);
} else if (mode === "malformed") {
  process.stdout.write("not-json\n");
} else if (mode === "absent-receipt") {
  process.stdout.write('{"kind":"result","requestId":"request-1"}\n');
} else if (mode === "missing-output") {
  process.stdout.write(JSON.stringify({
    kind: "result",
    requestId: "request-1",
    result: { status: "fit", engineVersion: "0.14.2", diagnostics: [], fetchAttempts: [], compileElapsedMs: 1, fit: { widthPt: 540, heightPt: 10, limitPt: 720, fits: true } },
  }) + "\n");
} else {
  process.stdout.write(JSON.stringify({
    kind: "result",
    requestId: "request-1",
    result: { status: "fit", engineVersion: "0.14.2", diagnostics: [], fetchAttempts: [], compileElapsedMs: 1, fit: { widthPt: "not-finite", heightPt: 10, limitPt: 720, fits: true } },
  }) + "\n");
}
