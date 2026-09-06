import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";
import type { FitObservation, ProbeStatus } from "./types.ts";

export async function sha256File(path: string): Promise<string> {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

export function sha256Bytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function writeBytes(path: string, bytes: Uint8Array): Promise<string> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return sha256Bytes(bytes);
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n");
}

export function relativePath(root: string, path: string): string {
  return relative(root, path).replaceAll("\\", "/");
}

export function parseFitMarker(text: string): FitObservation | null {
  const match = text.match(/SNC_PROBE_FIT\s+width=([0-9.]+)\s+height=([0-9.]+)\s+limit=([0-9.]+)\s+fits=(true|false)/);
  if (!match) return null;
  const widthPt = Number(match[1]);
  const heightPt = Number(match[2]);
  const limitPt = Number(match[3]);
  if (![widthPt, heightPt, limitPt].every(Number.isFinite)) return null;
  return { widthPt, heightPt, limitPt, fits: match[4] === "true" };
}

export function diagnosticStatus(fit: FitObservation | null, strictRejected: boolean, diagnostics: string[], outputExists: boolean): ProbeStatus {
  if (fit && !fit.fits) return "overflow";
  if (strictRejected || diagnostics.length > 0 || !fit) return "diagnostic";
  return outputExists ? "fit" : "failed";
}

export function stableBoolean(values: Array<string | undefined>): boolean | null {
  const present = values.filter((value): value is string => Boolean(value));
  return present.length > 1 ? present.every((value) => value === present[0]) : null;
}
