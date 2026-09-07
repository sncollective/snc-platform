import { createHash } from "node:crypto";

import {
  TemplateContentMappingSchema,
  TemplateJsonValueSchema,
} from "@snc/shared";
import type {
  TemplateContentMapping,
  TemplateJsonValue,
} from "@snc/shared";
import { err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { TemplateArtifactError } from "./template-artifact-error.js";

const MAX_INPUT_BYTES = 1 * 1024 * 1024;
const MAX_DEPTH = 32;
const MAX_NODES = 50_000;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const UTF8 = new TextDecoder("utf-8", { fatal: true });
const UTF8_ENCODER = new TextEncoder();

type ScanResult = { readonly text: string };

const failure = (
  reason: ConstructorParameters<typeof TemplateArtifactError>[0],
  message: string,
): Result<never, TemplateArtifactError> => err(new TemplateArtifactError(reason, message));

const digest = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

class JsonScanner {
  private readonly text: string;
  private offset = 0;
  private nodes = 0;

  constructor(text: string) {
    this.text = text;
  }

  scan(): ScanResult {
    this.skipWhitespace();
    this.readValue(1);
    this.skipWhitespace();
    if (this.offset !== this.text.length) throw new Error("trailing JSON data");
    return { text: this.text };
  }

  private readValue(depth: number): void {
    if (depth > MAX_DEPTH) throw new Error("JSON nesting limit exceeded");
    this.nodes += 1;
    if (this.nodes > MAX_NODES) throw new Error("JSON node limit exceeded");
    const character = this.text[this.offset];
    if (character === undefined) throw new Error("missing JSON value");
    if (character === "{") {
      this.readObject(depth);
      return;
    }
    if (character === "[") {
      this.readArray(depth);
      return;
    }
    if (character === '"') {
      this.readString();
      return;
    }
    if (character === "t" && this.consumeLiteral("true")) return;
    if (character === "f" && this.consumeLiteral("false")) return;
    if (character === "n" && this.consumeLiteral("null")) return;
    if (character === "-" || /[0-9]/.test(character)) {
      this.readNumber();
      return;
    }
    throw new Error("invalid JSON token");
  }

  private readObject(depth: number): void {
    this.offset += 1;
    this.skipWhitespace();
    if (this.text[this.offset] === "}") {
      this.offset += 1;
      return;
    }
    while (true) {
      this.skipWhitespace();
      if (this.text[this.offset] !== '"') throw new Error("object key must be a string");
      const key = this.readString();
      this.nodes += 1;
      if (this.nodes > MAX_NODES) throw new Error("JSON node limit exceeded");
      if (FORBIDDEN_KEYS.has(key)) throw new Error("forbidden JSON key");
      this.skipWhitespace();
      if (this.text[this.offset] !== ":") throw new Error("object key is missing a value");
      this.offset += 1;
      this.skipWhitespace();
      this.readValue(depth + 1);
      this.skipWhitespace();
      const delimiter = this.text[this.offset];
      if (delimiter === "}") {
        this.offset += 1;
        return;
      }
      if (delimiter !== ",") throw new Error("object entry is missing a delimiter");
      this.offset += 1;
    }
  }

  private readArray(depth: number): void {
    this.offset += 1;
    this.skipWhitespace();
    if (this.text[this.offset] === "]") {
      this.offset += 1;
      return;
    }
    while (true) {
      this.skipWhitespace();
      this.readValue(depth + 1);
      this.skipWhitespace();
      const delimiter = this.text[this.offset];
      if (delimiter === "]") {
        this.offset += 1;
        return;
      }
      if (delimiter !== ",") throw new Error("array entry is missing a delimiter");
      this.offset += 1;
    }
  }

  private readString(): string {
    const start = this.offset;
    this.offset += 1;
    while (this.offset < this.text.length) {
      const character = this.text[this.offset];
      if (character === undefined) throw new Error("unterminated JSON string");
      if (character === '"') {
        this.offset += 1;
        return JSON.parse(this.text.slice(start, this.offset)) as string;
      }
      if (character === "\\") {
        this.offset += 1;
        const escape = this.text[this.offset];
        if (escape === undefined || !["\"", "\\", "/", "b", "f", "n", "r", "t", "u"].includes(escape)) {
          throw new Error("invalid JSON string escape");
        }
        if (escape === "u") {
          const hex = this.text.slice(this.offset + 1, this.offset + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Error("invalid JSON unicode escape");
          this.offset += 5;
          continue;
        }
        this.offset += 1;
        continue;
      }
      if (character.charCodeAt(0) < 0x20) throw new Error("unescaped JSON control character");
      this.offset += 1;
    }
    throw new Error("unterminated JSON string");
  }

  private readNumber(): number {
    const start = this.offset;
    if (this.text[this.offset] === "-") this.offset += 1;
    if (this.text[this.offset] === "0") {
      this.offset += 1;
    } else {
      if (!/[1-9]/.test(this.text[this.offset] ?? "")) throw new Error("invalid JSON number");
      while (/[0-9]/.test(this.text[this.offset] ?? "")) this.offset += 1;
    }
    if (this.text[this.offset] === ".") {
      this.offset += 1;
      if (!/[0-9]/.test(this.text[this.offset] ?? "")) throw new Error("invalid JSON number fraction");
      while (/[0-9]/.test(this.text[this.offset] ?? "")) this.offset += 1;
    }
    if (this.text[this.offset] === "e" || this.text[this.offset] === "E") {
      this.offset += 1;
      if (this.text[this.offset] === "+" || this.text[this.offset] === "-") this.offset += 1;
      if (!/[0-9]/.test(this.text[this.offset] ?? "")) throw new Error("invalid JSON number exponent");
      while (/[0-9]/.test(this.text[this.offset] ?? "")) this.offset += 1;
    }
    const value = Number(this.text.slice(start, this.offset));
    if (!Number.isFinite(value)) throw new Error("nonfinite JSON number");
    return value;
  }

  private consumeLiteral(literal: string): boolean {
    if (this.text.slice(this.offset, this.offset + literal.length) !== literal) return false;
    this.offset += literal.length;
    return true;
  }

  private skipWhitespace(): void {
    while ([" ", "\t", "\n", "\r"].includes(this.text[this.offset] ?? "")) this.offset += 1;
  }
}

const inspectJson = (value: unknown): value is TemplateJsonValue => {
  if (!TemplateJsonValueSchema.safeParse(value).success) return false;
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 1 }];
  const seen = new WeakSet<object>();
  let nodes = 0;
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) return false;
    nodes += 1;
    if (nodes > MAX_NODES || current.depth > MAX_DEPTH) return false;
    if (current.value === null || typeof current.value === "string" || typeof current.value === "boolean" || typeof current.value === "number") continue;
    if (typeof current.value !== "object" || seen.has(current.value)) return false;
    seen.add(current.value);
    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) pending.push({ value: current.value[index], depth: current.depth + 1 });
      continue;
    }
    const objectValue = current.value as Record<string, unknown>;
    for (const key of Object.keys(objectValue)) {
      if (FORBIDDEN_KEYS.has(key)) return false;
      nodes += 1;
      if (nodes > MAX_NODES) return false;
      pending.push({ value: objectValue[key], depth: current.depth + 1 });
    }
  }
  return true;
};

const cloneJson = (value: TemplateJsonValue): TemplateJsonValue => {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item));
  if (value !== null && typeof value === "object") {
    const copy: Record<string, TemplateJsonValue> = {};
    for (const key of Object.keys(value)) copy[key] = cloneJson(value[key] as TemplateJsonValue);
    return copy;
  }
  return value;
};

const deepFreeze = <T>(value: T): T => {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  Object.freeze(value);
  return value;
};

const canonicalJson = (value: TemplateJsonValue, maxBytes: number): string => {
  let bytes = 0;
  const pieces: string[] = [];
  const append = (piece: string): void => {
    bytes += UTF8_ENCODER.encode(piece).byteLength;
    if (bytes > maxBytes) throw new Error("canonical JSON exceeds byte limit");
    pieces.push(piece);
  };
  const visit = (current: TemplateJsonValue): void => {
    if (current === null || typeof current === "string" || typeof current === "number" || typeof current === "boolean") {
      append(JSON.stringify(current));
      return;
    }
    if (Array.isArray(current)) {
      append("[");
      current.forEach((item, index) => {
        if (index > 0) append(",");
        visit(item);
      });
      append("]");
      return;
    }
    append("{");
    const keys = Object.keys(current).sort();
    keys.forEach((key, index) => {
      if (index > 0) append(",");
      append(JSON.stringify(key));
      append(":");
      visit(current[key] as TemplateJsonValue);
    });
    append("}");
  };
  visit(value);
  return pieces.join("");
};

const decodePointer = (pointer: string): string[] | null => {
  if (pointer === "") return [];
  if (!pointer.startsWith("/")) return null;
  const tokens = pointer.slice(1).split("/");
  const decoded: string[] = [];
  for (const token of tokens) {
    let output = "";
    for (let index = 0; index < token.length; index += 1) {
      const character = token[index];
      if (character !== "~") {
        output += character;
        continue;
      }
      const escaped = token[index + 1];
      if (escaped === "0") output += "~";
      else if (escaped === "1") output += "/";
      else return null;
      index += 1;
    }
    if (FORBIDDEN_KEYS.has(output) || output.includes("*") || output.includes("[") || output.includes("]") || output.includes("(") || output.includes(")") || output.includes("${")) return null;
    decoded.push(output);
  }
  return decoded;
};

const project = (
  root: TemplateJsonValue,
  pointer: string,
): { readonly found: true; readonly value: TemplateJsonValue } | { readonly found: false } | null => {
  const tokens = decodePointer(pointer);
  if (tokens === null) return null;
  let current: TemplateJsonValue = root;
  for (const token of tokens) {
    if (Array.isArray(current)) {
      if (!/^(0|[1-9][0-9]*)$/.test(token)) return null;
      const index = Number(token);
      if (!Number.isSafeInteger(index) || index < 0 || String(index) !== token) return null;
      if (index >= current.length) return { found: false };
      current = current[index] as TemplateJsonValue;
      continue;
    }
    if (current === null || typeof current !== "object" || !Object.prototype.hasOwnProperty.call(current, token)) return { found: false };
    current = current[token] as TemplateJsonValue;
  }
  return { found: true, value: current };
};

export interface TrustedTemplateInputModel {
  readonly schemaId: string;
  validateAndDefault(raw: TemplateJsonValue): Result<unknown, TemplateArtifactError>;
}

export type PreparedTemplateContent = Readonly<{
  bindings: Readonly<Record<string, TemplateJsonValue>>;
  inputSha256: string;
  mappedInputSha256: string;
}>;

export const prepareTemplateContent = (
  mapping: TemplateContentMapping,
  inputJson: Uint8Array,
  models: readonly TrustedTemplateInputModel[],
): Result<PreparedTemplateContent, TemplateArtifactError> => {
  const parsedMapping = TemplateContentMappingSchema.safeParse(mapping);
  if (!parsedMapping.success) return failure("INVALID_PACKAGE", "Template content mapping is invalid");
  if (!(inputJson instanceof Uint8Array)) return failure("INPUT_INVALID", "Template input must be UTF-8 JSON bytes");
  if (inputJson.byteLength > MAX_INPUT_BYTES) return failure("LIMIT_EXCEEDED", "Template input exceeds the byte limit");
  if (!Array.isArray(models) || models.some((model) => !model || typeof model.schemaId !== "string" || typeof model.validateAndDefault !== "function")) {
    return failure("INVALID_PACKAGE", "Template input model registry is invalid");
  }
  const copy = new Uint8Array(inputJson);
  const inputSha256 = digest(copy);
  let scan: ScanResult;
  try {
    const text = UTF8.decode(copy);
    if (text.charCodeAt(0) === 0xfeff) throw new Error("UTF-8 BOM is not accepted");
    scan = new JsonScanner(text).scan();
  } catch {
    return failure("INPUT_INVALID", "Template input is not valid bounded UTF-8 JSON");
  }

  let raw: unknown;
  try {
    raw = JSON.parse(scan.text) as unknown;
  } catch {
    return failure("INPUT_INVALID", "Template input is not valid JSON");
  }
  if (!inspectJson(raw)) return failure("INPUT_INVALID", "Template input is not bounded finite JSON");
  const matchingModels = models.filter((model) => model.schemaId === parsedMapping.data.schemaId);
  if (matchingModels.length === 0) return failure("ADAPTER_UNAVAILABLE", "Template input model is unavailable");
  if (matchingModels.length > 1) return failure("INVALID_PACKAGE", "Template input model registry is ambiguous");
  let validated: unknown;
  try {
    const result = matchingModels[0]?.validateAndDefault(raw);
    if (!result || !result.ok) return result && !result.ok ? result : failure("INPUT_INVALID", "Template input model rejected the input");
    validated = result.value;
  } catch {
    return failure("INPUT_INVALID", "Template input model rejected the input");
  }
  if (!inspectJson(validated)) return failure("INPUT_INVALID", "Template input model returned invalid JSON");
  const validatedCopy = cloneJson(validated);
  deepFreeze(validatedCopy);
  try {
    canonicalJson(validatedCopy, MAX_INPUT_BYTES);
  } catch {
    return failure("LIMIT_EXCEEDED", "Validated template input exceeds the canonical byte limit");
  }

  if (parsedMapping.data.bindings.some((binding) => FORBIDDEN_KEYS.has(binding.name))) {
    return failure("INPUT_INVALID", "Template binding name is forbidden");
  }
  const bindings: Record<string, TemplateJsonValue> = {};
  for (const binding of parsedMapping.data.bindings) {
    const selected = project(validatedCopy, binding.pointer);
    if (selected === null) return failure("INPUT_INVALID", "Template content pointer is invalid");
    if (!selected.found) {
      if (binding.required) return failure("INPUT_INVALID", "Required template content is missing");
      continue;
    }
    bindings[binding.name] = cloneJson(selected.value);
  }
  // Projection can duplicate a large subtree and adds a wrapper level. Re-run
  // the same structural walk after projection so the returned record cannot
  // evade depth/node limits that were enforced on the validated root.
  if (!inspectJson(bindings)) return failure("INPUT_INVALID", "Mapped template content is not bounded finite JSON");
  const frozenBindings = deepFreeze(bindings);
  let mappedCanonical: string;
  try {
    mappedCanonical = canonicalJson(frozenBindings, MAX_INPUT_BYTES);
  } catch {
    return failure("LIMIT_EXCEEDED", "Mapped template content exceeds the canonical byte limit");
  }
  return ok(Object.freeze({
    bindings: frozenBindings,
    inputSha256,
    mappedInputSha256: digest(UTF8_ENCODER.encode(mappedCanonical)),
  }));
};
