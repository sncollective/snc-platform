import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createStubBin, findExecutable, runWithStubs, type StubBin } from "./helpers/stub-bin.ts";

const REPO_ROOT = join(import.meta.dir, "..", "..");

/** The `test:unit` line as `bun run test:unit` hands it to the system shell. */
const TEST_UNIT: string = (JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as {
  scripts: Record<string, string>;
}).scripts["test:unit"]!;

const SH = findExecutable("sh");

/** Every suite `test:unit` must run, in order: workspaces, workers, then repository script tests. */
const SUITES: readonly {
  /** What `bun run` is asked to run. */
  readonly invocation: string;
  /** The argument that identifies the suite to the stub. */
  readonly failOn: string;
  /** How the runner names the suite when it reports a failure. */
  readonly label: string;
}[] = [
  { invocation: "bun run --filter @snc/shared test", failOn: "@snc/shared", label: "@snc/shared unit tests" },
  { invocation: "bun run --filter @snc/web test", failOn: "@snc/web", label: "@snc/web unit tests" },
  { invocation: "bun run --filter @snc/api test:unit", failOn: "@snc/api", label: "@snc/api unit tests" },
  { invocation: "bun run test:template-render", failOn: "test:template-render", label: "template-render worker tests" },
  { invocation: "bun run test:photo-treatment", failOn: "test:photo-treatment", label: "photo-treatment worker tests" },
  { invocation: "bun run test:scripts", failOn: "test:scripts", label: "repository script tests" },
];

/** Fails whichever suite `$STUB_FAILING` names; every other call succeeds. */
const FAILING_BUN = `
for arg in "$@"; do
  if grep -qxF -- "$arg" "$STUB_FAILING" 2>/dev/null; then exit 1; fi
done
`;

/** Runs the real `test:unit` entry point with `bun` replaced by the stub. */
function runTestUnit(stubs: StubBin, failingSuite?: string): ReturnType<typeof runWithStubs> {
  const failing = join(dirname(stubs.log), "failing.txt");
  writeFileSync(failing, failingSuite === undefined ? "" : `${failingSuite}\n`);
  return runWithStubs(SH, ["-c", TEST_UNIT], { stubs, cwd: REPO_ROOT, env: { STUB_FAILING: failing } });
}

describe("bun run test:unit", () => {
  let stubs: StubBin;

  beforeEach(async () => {
    stubs = await createStubBin();
    await stubs.stub("bun", FAILING_BUN);
  });

  afterEach(async () => {
    await stubs.remove();
  });

  it("runs every suite, in order, and exits 0 when they pass", () => {
    const run = runTestUnit(stubs);

    expect(run.calls).toEqual(SUITES.map((suite) => suite.invocation));
    expect(run.status).toBe(0);
  });

  for (const suite of SUITES) {
    it(`still runs every suite, and exits non-zero naming it, when ${suite.failOn} fails`, () => {
      const run = runTestUnit(stubs, suite.failOn);

      expect(run.calls).toEqual(SUITES.map((candidate) => candidate.invocation));
      expect(run.status).toBe(1);
      expect(run.stderr).toContain("test:unit FAILED");
      expect(run.stderr).toContain(suite.label);
    });
  }
});
