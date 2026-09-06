import { runBounded } from "./process.ts";
import { sha256Bytes } from "./evidence.ts";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export interface PdfInspection {
  textSha256?: string;
  rasterSha256?: string;
  diagnostics: string[];
  text: string;
  info: string;
  rasterPath?: string;
}

export async function inspectPdf(pdfPath: string, cwd: string): Promise<PdfInspection> {
  const diagnostics: string[] = [];
  const infoResult = await runBounded(process.env.SNC_PDFINFO_BIN ?? "pdfinfo", [pdfPath], { cwd, timeoutMs: 10_000 });
  const textResult = await runBounded(process.env.SNC_PDFTOTEXT_BIN ?? "pdftotext", [pdfPath, "-"], { cwd, timeoutMs: 10_000 });
  const text = textResult.stdout;
  const normalizedText = text.replace(/\s+/g, " ").trim();
  if (infoResult.stderr.trim()) diagnostics.push(`pdfinfo stderr: ${infoResult.stderr.trim()}`);
  if (textResult.stderr.trim()) diagnostics.push(`pdftotext stderr: ${textResult.stderr.trim()}`);
  if (infoResult.exitCode !== 0) diagnostics.push(`pdfinfo failed: ${infoResult.stderr.trim() || infoResult.exitCode}`);
  if (textResult.exitCode !== 0) diagnostics.push(`pdftotext failed: ${textResult.stderr.trim() || textResult.exitCode}`);
  const rasterPrefix = join(dirname(pdfPath), "render");
  const rasterPath = `${rasterPrefix}.png`;
  const rasterResult = await runBounded(process.env.SNC_PDFTOPPM_BIN ?? "pdftoppm", ["-png", "-singlefile", pdfPath, rasterPrefix], { cwd, timeoutMs: 20_000 });
  if (rasterResult.exitCode !== 0) diagnostics.push(`pdftoppm failed: ${rasterResult.stderr.trim() || rasterResult.exitCode}`);
  let rasterSha256: string | undefined;
  try { rasterSha256 = sha256Bytes(await readFile(rasterPath)); } catch { /* no raster for failed output */ }
  return {
    ...(normalizedText ? { textSha256: sha256Bytes(Buffer.from(normalizedText)) } : {}),
    ...(rasterSha256 ? { rasterSha256 } : {}),
    diagnostics: diagnostics.slice(0, 20),
    text,
    info: infoResult.stdout,
    ...(rasterSha256 ? { rasterPath } : {}),
  };
}
