import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { copyFile, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStubBin, findExecutable, runWithStubs, type StubBin } from "../helpers/stub-bin.ts";

const REPO_ROOT = join(import.meta.dir, "..", "..", "..");
const INSTALLER = join(REPO_ROOT, "scripts", "dev", "install-git-hooks.sh");
const BASH = findExecutable("bash");

/** `git rev-parse --git-dir` succeeds unless `$STUB_GIT_EXIT` says otherwise. */
const GIT = `exit "\${STUB_GIT_EXIT:-0}"`;
/** `pre-commit install` succeeds unless `$STUB_PRE_COMMIT_EXIT` says otherwise. */
const PRE_COMMIT = `exit "\${STUB_PRE_COMMIT_EXIT:-0}"`;
/** Answers the installer's two probes; `pre_commit` is importable only when `$STUB_PRE_COMMIT_IMPORTABLE` is 0. */
const PYTHON3 = `
case " $* " in
  *" import pre_commit "*) exit "\${STUB_PRE_COMMIT_IMPORTABLE:-1}" ;;
  *" pip install "*) exit "\${STUB_PIP_EXIT:-0}" ;;
esac
`;
/** Stands in for the `bash <script>` calls the bootstrap makes; the hook installer fails when `$STUB_HOOKS_EXIT` says so. */
const BASH_STUB = `
case "$1" in
  */install-git-hooks.sh) exit "\${STUB_HOOKS_EXIT:-0}" ;;
esac
`;

/** Only `dirname`, `git`, and `python3` on an isolated PATH: host `pre-commit` cannot leak in. */
async function stubWithoutPreCommitOnPath(stubs: StubBin): Promise<void> {
  await stubs.passthrough("dirname");
  await stubs.stub("git", GIT);
  await stubs.stub("python3", PYTHON3);
}

describe("scripts/dev/install-git-hooks.sh", () => {
  let stubs: StubBin;

  beforeEach(async () => {
    stubs = await createStubBin();
  });

  afterEach(async () => {
    await stubs.remove();
  });

  it("installs the hooks with the pre-commit found on PATH", async () => {
    await stubs.stub("git", GIT);
    await stubs.stub("pre-commit", PRE_COMMIT);

    const run = runWithStubs(BASH, [INSTALLER], { stubs, cwd: tmpdir() });

    expect(run.calls).toEqual(["git rev-parse --git-dir", "pre-commit install"]);
    expect(run.status).toBe(0);
  });

  it("uses the per-user install (python3 -m pre_commit) when pre-commit is not on PATH", async () => {
    await stubWithoutPreCommitOnPath(stubs);

    const run = runWithStubs(BASH, [INSTALLER], {
      stubs,
      isolatedPath: true,
      env: { STUB_PRE_COMMIT_IMPORTABLE: "0" },
    });

    expect(run.calls).toEqual([
      "git rev-parse --git-dir",
      "python3 -c import pre_commit",
      "python3 -m pre_commit install",
    ]);
    expect(run.status).toBe(0);
  });

  it("installs pre-commit for the user first when it is missing altogether", async () => {
    await stubWithoutPreCommitOnPath(stubs);

    const run = runWithStubs(BASH, [INSTALLER], { stubs, isolatedPath: true });

    expect(run.calls).toEqual([
      "git rev-parse --git-dir",
      "python3 -c import pre_commit",
      "python3 -m pip install --user pre-commit",
      "python3 -m pre_commit install",
    ]);
    expect(run.status).toBe(0);
  });

  it("says why and exits non-zero when pre-commit cannot be installed", async () => {
    await stubWithoutPreCommitOnPath(stubs);

    const run = runWithStubs(BASH, [INSTALLER], {
      stubs,
      isolatedPath: true,
      env: { STUB_PIP_EXIT: "1" },
    });

    expect(run.calls).not.toContain("python3 -m pre_commit install");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("pre-commit");
  });

  it("leaves a directory without a usable git directory alone, and says so", async () => {
    await stubs.stub("git", GIT);
    await stubs.stub("pre-commit", PRE_COMMIT);

    const run = runWithStubs(BASH, [INSTALLER], { stubs, env: { STUB_GIT_EXIT: "128" } });

    expect(run.calls).toEqual(["git rev-parse --git-dir"]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("git");
  });

  it("does not report success when pre-commit itself fails to install the hooks", async () => {
    await stubs.stub("git", GIT);
    await stubs.stub("pre-commit", PRE_COMMIT);

    const run = runWithStubs(BASH, [INSTALLER], { stubs, env: { STUB_PRE_COMMIT_EXIT: "3" } });

    expect(run.status).not.toBe(0);
    expect(run.stdout).not.toContain("installed");
  });

  it("is safe to run again on every dev start", async () => {
    await stubs.stub("git", GIT);
    await stubs.stub("pre-commit", PRE_COMMIT);

    const first = runWithStubs(BASH, [INSTALLER], { stubs });
    const second = runWithStubs(BASH, [INSTALLER], { stubs });

    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    expect(second.calls.filter((call) => call === "pre-commit install")).toHaveLength(2);
  });
});

describe("scripts/dev/start-dev.sh", () => {
  let stubs: StubBin;
  let root: string;

  /** A throwaway copy of the dev scripts, so the bootstrap's repo root lands inside the temp directory. */
  async function makeBootstrapCopy(): Promise<string> {
    const copy = await mkdtemp(join(tmpdir(), "snc-start-dev-"));
    const scripts = join(copy, "scripts", "dev");
    await mkdir(scripts, { recursive: true });
    await mkdir(join(copy, "liquidsoap"));
    for (const name of await readdir(join(REPO_ROOT, "scripts", "dev"))) {
      if (name.endsWith(".sh")) await copyFile(join(REPO_ROOT, "scripts", "dev", name), join(scripts, name));
    }
    return copy;
  }

  /**
   * Every external command the bootstrap runs, as a stub. `bash` stands in for the other
   * dev scripts it calls (the hook installer among them), so the installer's own behaviour is
   * covered by the tests above, and only its wiring here.
   */
  async function stubDevStack(stubBin: StubBin): Promise<void> {
    await stubBin.stub("node");
    await stubBin.stub("docker", `exit "\${STUB_DOCKER_EXIT:-0}"`);
    await stubBin.stub("sleep");
    await stubBin.stub("bash", BASH_STUB);
    await stubBin.stub("pm2");
  }

  function runBootstrap(env: Readonly<Record<string, string>> = {}): ReturnType<typeof runWithStubs> {
    return runWithStubs(BASH, [join(root, "scripts", "dev", "start-dev.sh")], { stubs, env });
  }

  const installerCalls = (calls: readonly string[]): string[] =>
    calls.filter((call) => call.endsWith("/install-git-hooks.sh"));

  beforeEach(async () => {
    stubs = await createStubBin();
    root = await makeBootstrapCopy();
  });

  afterEach(async () => {
    await stubs.remove();
    await rm(root, { recursive: true, force: true });
  });

  it("installs the pre-commit hooks as part of the bootstrap", async () => {
    await stubDevStack(stubs);

    const run = runBootstrap();

    expect(installerCalls(run.calls)).toHaveLength(1);
    expect(run.calls.at(-1)).toContain("pm2 start");
    expect(run.status).toBe(0);
    expect(run.stderr).not.toContain("NOT installed");
  });

  it("installs the hooks before anything that needs Docker, so they land even while the daemon is still down", async () => {
    await stubDevStack(stubs);

    const run = runBootstrap({ STUB_DOCKER_EXIT: "1" });

    const installer = installerCalls(run.calls)[0];
    const firstDockerCall = run.calls.findIndex((call) => call.startsWith("docker "));
    expect(installer).toBeDefined();
    expect(run.calls.indexOf(installer!)).toBeLessThan(firstDockerCall);
    // The premise: without a Docker daemon the bootstrap stops before the dev servers...
    expect(run.stderr).toContain("Docker daemon not ready");
    expect(run.calls.some((call) => call.startsWith("pm2 "))).toBe(false);
    // ...and must still have installed the hooks by then.
    expect(run.status).toBe(0);
  });

  it("still brings the stack up when the hooks cannot be installed", async () => {
    await stubDevStack(stubs);

    const run = runBootstrap({ STUB_HOOKS_EXIT: "1" });

    expect(run.calls.at(-1)).toContain("pm2 start");
    expect(run.status).toBe(0);
    expect(run.stderr).toContain("NOT installed");
  });
});
