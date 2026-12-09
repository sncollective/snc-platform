import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { accessSync, constants, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStubBin, findExecutable, runWithStubs, type StubBin } from "../helpers/stub-bin.ts";

const REPO_ROOT = join(import.meta.dir, "..", "..", "..");
const INSTALLER = join(REPO_ROOT, "scripts", "dev", "install-nextup.sh");
const BASH = findExecutable("bash");

/** The release the installer pins, read from the script so a version bump needs no test change. */
const PINNED: string = /^readonly NEXTUP_VERSION="([^"]+)"$/m.exec(readFileSync(INSTALLER, "utf8"))![1]!;
const RELEASE_NAME = `nextup-${PINNED}-x86_64-unknown-linux-musl`;
const RELEASE_URL = `https://code.s-nc.org/Kevoun/NextUp/releases/download/v${PINNED}`;

/** `uname -s` / `uname -m`: a Linux x86_64 host unless `$STUB_UNAME_S` / `$STUB_UNAME_M` say otherwise. */
const UNAME = `
case "$1" in
  -s) echo "\${STUB_UNAME_S:-Linux}" ;;
  -m) echo "\${STUB_UNAME_M:-x86_64}" ;;
esac
`;
/** `curl`: downloads nothing, and fails with `$STUB_CURL_EXIT` when set. */
const CURL = `exit "\${STUB_CURL_EXIT:-0}"`;
/** `sha256sum --check`: passes unless `$STUB_SHA256SUM_EXIT` says otherwise. */
const SHA256SUM = `exit "\${STUB_SHA256SUM_EXIT:-0}"`;
/** The `nextup` already on PATH: reports `$STUB_NEXTUP_ON_PATH`. */
const NEXTUP_ON_PATH = `echo "nextup \${STUB_NEXTUP_ON_PATH:?} (stub)"`;
/**
 * `tar -xzf ARCHIVE -C DIR MEMBER`: lays down an executable at DIR/MEMBER that
 * reports `$STUB_NEXTUP_VERSION` (the pin) unless `$STUB_NEXTUP_REPORTED` is set.
 */
const TAR = `
prev="" cur=""
for arg; do prev="$cur"; cur="$arg"; done
mkdir -p "$prev/\${cur%/*}"
printf '#!/bin/sh\\necho "nextup %s (stub)"\\n' "\${STUB_NEXTUP_REPORTED:-\${STUB_NEXTUP_VERSION:?}}" > "$prev/$cur"
chmod 0755 "$prev/$cur"
`;
/**
 * `install [-m MODE] SRC DST`: copies SRC to DST, refusing a DST under
 * `$STUB_UNWRITABLE_DIR` the way a system directory refuses an ordinary user —
 * unless it is reached through the `sudo` stub. With `$STUB_INSTALL_BROKEN` it
 * writes an empty, unexecutable file instead.
 */
const INSTALL = `
prev="" cur=""
for arg; do prev="$cur"; cur="$arg"; done
case "$cur" in
  "\${STUB_UNWRITABLE_DIR:-/nonexistent}"/*)
    [ "\${STUB_VIA_SUDO:-0}" = 1 ] || exit 1 ;;
esac
if [ -n "\${STUB_INSTALL_BROKEN:-}" ]; then : > "$cur"; else cp "$prev" "$cur" && chmod 0755 "$cur"; fi
`;
/** `sudo -n COMMAND...`: fails with `$STUB_SUDO_EXIT` when set, else runs COMMAND marked as run through sudo. */
const SUDO = `
[ "\${STUB_SUDO_EXIT:-0}" = 0 ] || exit "\${STUB_SUDO_EXIT}"
shift
[ "$1" = true ] && exit 0
STUB_VIA_SUDO=1 "$@"
`;

/** The release tarball and the executable inside it, as named under the installer's work directory. */
const archive = (work: string): string => `${work}/${RELEASE_NAME}.tar.gz`;
const extracted = (work: string): string => `${work}/${RELEASE_NAME}/nextup`;

/**
 * Every invocation the installer makes before it can install, in order: the
 * host check, then the download, the checksum check and the extraction.
 */
const downloadAndVerify = (work: string): readonly string[] => [
  "uname -s",
  "uname -m",
  `curl -fsSL -o ${archive(work)} ${RELEASE_URL}/${RELEASE_NAME}.tar.gz`,
  `curl -fsSL -o ${archive(work)}.sha256 ${RELEASE_URL}/${RELEASE_NAME}.tar.gz.sha256`,
  `sha256sum --check --strict ${RELEASE_NAME}.tar.gz.sha256`,
  `tar -xzf ${archive(work)} -C ${work} ${RELEASE_NAME}/nextup`,
];

describe("scripts/dev/install-nextup.sh", () => {
  let stubs: StubBin;
  let root: string;
  let home: string;
  let tmp: string;
  let dest: string;

  /** The installer on an isolated PATH: only the stubs and the core utilities it shells out to. */
  async function stubInstaller(): Promise<void> {
    for (const command of ["awk", "chmod", "cp", "mkdir", "mktemp", "rm"]) await stubs.passthrough(command);
    await stubs.stub("uname", UNAME);
    await stubs.stub("curl", CURL);
    await stubs.stub("sha256sum", SHA256SUM);
    await stubs.stub("tar", TAR);
    await stubs.stub("install", INSTALL);
    await stubs.stub("sudo", SUDO);
  }

  function runInstaller(env: Readonly<Record<string, string>> = {}): ReturnType<typeof runWithStubs> {
    const result = runWithStubs(BASH, [INSTALLER], {
      stubs,
      isolatedPath: true,
      env: { HOME: home, NEXTUP_INSTALL_DIR: dest, STUB_NEXTUP_VERSION: PINNED, ...env },
    });
    // The installer works in a fresh `mktemp -d` under TMPDIR on every run; name
    // that directory as `tmp` so call lists stay comparable.
    const scratch = new RegExp(`${tmp}/tmp\\.[A-Za-z0-9]+`, "g");
    const normalize = (call: string): string => call.replace(scratch, tmp);
    return { ...result, calls: result.calls.map(normalize) };
  }

  beforeEach(async () => {
    stubs = await createStubBin();
    root = await mkdtemp(join(tmpdir(), "snc-install-nextup-"));
    home = join(root, "home");
    tmp = join(root, "tmp");
    dest = join(root, "bin");
    for (const dir of [home, tmp, dest]) await mkdir(dir);
  });

  afterEach(async () => {
    await stubs.remove();
    await rm(root, { recursive: true, force: true });
  });

  it("downloads the pinned release, checks its checksum and installs it into NEXTUP_INSTALL_DIR", async () => {
    await stubInstaller();
    const run = runInstaller({ TMPDIR: tmp });

    expect(run.calls).toEqual([
      ...downloadAndVerify(tmp),
      `install -m 0755 ${extracted(tmp)} ${dest}/nextup`,
    ]);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(`nextup ${PINNED} installed to ${dest}/nextup`);
    accessSync(join(dest, "nextup"), constants.X_OK);
  });

  it("installs through passwordless sudo when the directory is not writable by this user", async () => {
    await stubInstaller();
    const run = runInstaller({ TMPDIR: tmp, STUB_UNWRITABLE_DIR: dest });

    expect(run.calls).toEqual([
      ...downloadAndVerify(tmp),
      // Refused as this user, then repeated through sudo. The sudo stub hands off
      // to the install stub, which logs that call too.
      `install -m 0755 ${extracted(tmp)} ${dest}/nextup`,
      "sudo -n true",
      `sudo -n mkdir -p ${dest}`,
      `sudo -n install -m 0755 ${extracted(tmp)} ${dest}/nextup`,
      `install -m 0755 ${extracted(tmp)} ${dest}/nextup`,
    ]);
    expect(run.status).toBe(0);
    accessSync(join(dest, "nextup"), constants.X_OK);
  });

  it("falls back to ~/.local/bin, saying it is not on PATH, when the directory is not writable and sudo needs a password", async () => {
    await stubInstaller();
    const run = runInstaller({ TMPDIR: tmp, STUB_UNWRITABLE_DIR: dest, STUB_SUDO_EXIT: "1" });

    expect(run.calls.slice(0, downloadAndVerify(tmp).length + 2)).toEqual([
      ...downloadAndVerify(tmp),
      `install -m 0755 ${extracted(tmp)} ${dest}/nextup`,
      "sudo -n true",
    ]);
    expect(run.calls).toContain(`install -m 0755 ${extracted(tmp)} ${home}/.local/bin/nextup`);
    expect(run.status).toBe(0);
    expect(run.stderr).toContain(`${home}/.local/bin is not on PATH`);
    accessSync(join(home, ".local", "bin", "nextup"), constants.X_OK);
  });

  it("leaves a nextup of the pinned version already on PATH alone", async () => {
    await stubInstaller();
    await stubs.stub("nextup", NEXTUP_ON_PATH);

    const run = runInstaller({ NEXTUP_INSTALL_DIR: "", STUB_NEXTUP_ON_PATH: PINNED });

    expect(run.calls).toEqual(["uname -s", "uname -m", "nextup --version"]);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(`nextup ${PINNED} is already on PATH`);
  });

  it("still installs into NEXTUP_INSTALL_DIR when the pin is already on PATH elsewhere", async () => {
    await stubInstaller();
    await stubs.stub("nextup", NEXTUP_ON_PATH);

    const run = runInstaller({ TMPDIR: tmp, STUB_NEXTUP_ON_PATH: PINNED });

    expect(run.calls).toContain(`install -m 0755 ${extracted(tmp)} ${dest}/nextup`);
    expect(run.status).toBe(0);
    expect(run.stderr).toContain(`nextup ${PINNED} is first on PATH at ${stubs.dir}/nextup`);
    accessSync(join(dest, "nextup"), constants.X_OK);
  });

  it("notes a different nextup that is first on PATH, and still installs the pin", async () => {
    await stubInstaller();
    await stubs.stub("nextup", NEXTUP_ON_PATH);

    const run = runInstaller({ TMPDIR: tmp, STUB_NEXTUP_ON_PATH: "0.0.1" });

    expect(run.status).toBe(0);
    expect(run.stderr).toContain(`nextup 0.0.1 is first on PATH at ${stubs.dir}/nextup`);
    expect(run.stderr).toContain(`the pinned ${PINNED} is at ${dest}/nextup`);
    accessSync(join(dest, "nextup"), constants.X_OK);
  });

  it("stops before the checksum when the download fails", async () => {
    await stubInstaller();

    const run = runInstaller({ TMPDIR: tmp, STUB_CURL_EXIT: "22" });

    expect(run.calls).toEqual(downloadAndVerify(tmp).slice(0, 3));
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("could not download");
  });

  it("installs nothing when the tarball does not match its published checksum", async () => {
    await stubInstaller();

    const run = runInstaller({ TMPDIR: tmp, STUB_SHA256SUM_EXIT: "1" });

    expect(run.calls).toEqual(downloadAndVerify(tmp).slice(0, 5));
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("does not match its published SHA-256");
    expect(() => accessSync(join(dest, "nextup"))).toThrow();
  });

  it("does not report success when the installed executable reports another version", async () => {
    await stubInstaller();

    const run = runInstaller({ TMPDIR: tmp, STUB_NEXTUP_REPORTED: "9.9.9" });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`${dest}/nextup does not report nextup ${PINNED} (got: 'nextup 9.9.9 (stub)')`);
    expect(run.stdout).not.toContain("installed");
  });

  it("does not report success when the installed file cannot be run", async () => {
    await stubInstaller();

    const run = runInstaller({ TMPDIR: tmp, STUB_INSTALL_BROKEN: "1" });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`${dest}/nextup does not report nextup ${PINNED} (got: '')`);
    expect(run.stdout).not.toContain("installed");
  });

  it("refuses a host that is not Linux x86_64 and points at the source build", async () => {
    await stubInstaller();

    const run = runInstaller({ STUB_UNAME_S: "Darwin" });

    expect(run.calls).toEqual(["uname -s", "uname -m"]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`build nextup ${PINNED} from a NextUp source checkout`);
  });
});
