const mode = process.env.FAKE_WORKER_MODE ?? "absent-receipt";
if (mode === "malformed") {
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
