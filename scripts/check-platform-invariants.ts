#!/usr/bin/env bun
/**
 * check-platform-invariants — fast, deterministic lint for the mechanical rules
 * extracted from the retired `scan-*` rule libraries and the coding conventions
 * in AGENTS.md. It complements `tsc --noEmit`: every rule here is a project
 * convention the compiler does not enforce.
 *
 * Shrink-only baseline. Pre-existing legacy violations are recorded in
 * scripts/platform-invariants-baseline.json keyed by rule + file + identifier,
 * so they never block unrelated work. Any violation NOT in the baseline fails
 * the run with exit 1. Entries whose violation has since been fixed are
 * reported as resolved; ratify the shrink deliberately with --update-baseline.
 *
 * Read-only by default: a normal invocation mutates no file.
 *
 * Usage:
 *   bun scripts/check-platform-invariants.ts                    # check (read-only)
 *   bun scripts/check-platform-invariants.ts --update-baseline  # ratify baseline
 *   bun scripts/check-platform-invariants.ts --help
 */

import * as ts from "typescript";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// ── Types ──

type RuleName =
  | "node-builtin-protocol"
  | "react-import-correctness"
  | "web-zod-mini"
  | "structural-conventions"
  | "jsx-img-alt"
  | "always-tier-jsdoc"
  | "route-validator-import";

interface Violation {
  readonly rule: RuleName;
  /** Repo-relative POSIX path. */
  readonly file: string;
  /** Stable identity within the file (survives line shifts). */
  readonly key: string;
  readonly line: number;
  readonly message: string;
}

interface BaselineEntry {
  readonly rule: RuleName;
  readonly file: string;
  readonly key: string;
  readonly detail: string;
}

interface Baseline {
  readonly version: 1;
  readonly description: string;
  readonly entries: readonly BaselineEntry[];
}

interface ParsedFile {
  /** Repo-relative POSIX path. */
  readonly file: string;
  readonly text: string;
  readonly sourceFile: ts.SourceFile;
  readonly lineCount: number;
}

interface Rule {
  readonly name: RuleName;
  readonly title: string;
  /** Repo-relative directory prefixes a file must fall under for the rule to run. */
  readonly scopes: readonly string[];
  readonly run: (parsed: ParsedFile) => readonly Violation[];
}

interface CheckResult {
  readonly filesChecked: number;
  readonly found: readonly Violation[];
  readonly baselined: readonly Violation[];
  readonly fresh: readonly Violation[];
  readonly resolved: readonly BaselineEntry[];
}

// ── Constants ──

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const BASELINE_PATH = join(REPO_ROOT, "scripts", "platform-invariants-baseline.json");

const API_SRC = "apps/api/src";
const WEB_SRC = "apps/web/src";
const SHARED_SRC = "packages/shared/src";
const API_ROUTES = "apps/api/src/routes";
const API_SCHEMA = "apps/api/src/db/schema";
const API_SERVICES = "apps/api/src/services";

const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".output", ".next", ".vinxi", ".tanstack"]);
const SOURCE_EXT = /\.(ts|tsx)$/;

/** Node core modules that must be imported with the `node:` prefix. */
const NODE_BUILTINS = new Set([
  "fs", "fs/promises", "path", "crypto", "url", "os", "child_process", "stream", "util",
  "http", "https", "net", "events", "buffer", "assert", "timers", "timers/promises",
  "worker_threads", "zlib",
]);

/** `react-dom` APIs that are wrong when imported from `react` (they break under SSR). */
const REACT_DOM_ONLY_EXPORTS = new Set(["createRoot", "hydrateRoot", "createPortal", "flushSync"]);
/** Entry points that live in `react-dom/client`, not `react-dom`. */
const REACT_DOM_CLIENT_ONLY_EXPORTS = new Set(["createRoot", "hydrateRoot"]);

/** Route files target 400 lines; anything over this ceiling must be split. */
const ROUTE_FILE_LINE_CEILING = 600;

// ── File walking and parsing ──

function walkFiles(relativeDir: string, recursive: boolean, out: string[] = []): string[] {
  const absoluteDir = join(REPO_ROOT, relativeDir);
  if (!existsSync(absoluteDir)) return out;
  for (const entry of readdirSync(absoluteDir).sort()) {
    if (SKIP_DIRS.has(entry)) continue;
    const relativePath = `${relativeDir}/${entry}`;
    if (statSync(join(REPO_ROOT, relativePath)).isDirectory()) {
      if (recursive) walkFiles(relativePath, true, out);
      continue;
    }
    if (SOURCE_EXT.test(entry)) out.push(relativePath);
  }
  return out;
}

function collectScopedFiles(): string[] {
  const files = new Set<string>();
  for (const scope of [API_SRC, WEB_SRC, SHARED_SRC]) {
    for (const file of walkFiles(scope, true)) files.add(file);
  }
  for (const scope of [API_ROUTES, API_SCHEMA]) {
    for (const file of walkFiles(scope, false)) files.add(file);
  }
  return [...files].sort();
}

/** Count lines the way an editor shows them (a trailing newline does not add a line). */
function countLines(text: string): number {
  if (text.length === 0) return 0;
  return text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

function parseFile(file: string): ParsedFile {
  return parseSource(file, readFileSync(join(REPO_ROOT, file), "utf8"));
}

/** Parses in-memory source exactly as `file` would be parsed when read from disk. */
export function parseSource(file: string, text: string): ParsedFile {
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    false,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  return { file, text, sourceFile, lineCount: countLines(text) };
}

function inScope(file: string, scopes: readonly string[]): boolean {
  return scopes.some((scope) => file.startsWith(`${scope}/`));
}

function lineOf(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function walkAst(node: ts.Node, visit: (child: ts.Node) => void): void {
  ts.forEachChild(node, (child) => {
    visit(child);
    walkAst(child, visit);
  });
}

function basename(file: string): string {
  return file.slice(file.lastIndexOf("/") + 1);
}

function isZodModule(specifier: ts.Expression): boolean {
  return ts.isStringLiteral(specifier) && specifier.text === "zod";
}

/** True when the node's leading trivia contains a `/** ... *\/` block (what the parser attaches as JSDoc). */
function hasLeadingJsdoc(text: string, node: ts.Node): boolean {
  const ranges = ts.getLeadingCommentRanges(text, node.getFullStart());
  return ranges?.some((range) => {
    const comment = text.slice(range.pos, range.end);
    return comment.startsWith("/**") && comment !== "/**/";
  }) ?? false;
}

function isExported(node: ts.FunctionDeclaration | ts.VariableStatement): boolean {
  return node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
}

// ── Rules ──

const nodeBuiltinProtocol: Rule = {
  name: "node-builtin-protocol",
  title: "Node core module imports use the `node:` prefix",
  scopes: [API_SRC, WEB_SRC, SHARED_SRC],
  run: ({ file, sourceFile }) => {
    const violations: Violation[] = [];
    const record = (specifier: ts.Expression, node: ts.Node): void => {
      if (!ts.isStringLiteral(specifier) || !NODE_BUILTINS.has(specifier.text)) return;
      violations.push({
        rule: "node-builtin-protocol",
        file,
        key: `import:${specifier.text}`,
        line: lineOf(sourceFile, node),
        message: `Import the Node builtin "${specifier.text}" as "node:${specifier.text}".`,
      });
    };
    for (const statement of sourceFile.statements) {
      if ((ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement))
        && statement.moduleSpecifier !== undefined) {
        record(statement.moduleSpecifier, statement);
      }
    }
    walkAst(sourceFile, (node) => {
      if (!ts.isCallExpression(node) || node.arguments.length === 0) return;
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      if (isDynamicImport || isRequire) record(node.arguments[0]!, node);
    });
    return violations;
  },
};

const reactImportCorrectness: Rule = {
  name: "react-import-correctness",
  title: "react-dom entry points are imported from the right package",
  scopes: [API_SRC, WEB_SRC, SHARED_SRC],
  run: ({ file, sourceFile }) => {
    const violations: Violation[] = [];
    for (const statement of sourceFile.statements) {
      if (!ts.isImportDeclaration(statement) || statement.importClause === undefined) continue;
      const bindings = statement.importClause.namedBindings;
      if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
      const specifier = ts.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : "";
      for (const element of bindings.elements) {
        const name = element.propertyName?.text ?? element.name.text;
        if (specifier === "react" && REACT_DOM_ONLY_EXPORTS.has(name)) {
          violations.push({
            rule: "react-import-correctness", file, key: `import:react:${name}`, line: lineOf(sourceFile, element),
            message: `"${name}" must not be imported from "react" (it lives in "react-dom" or "react-dom/client").`,
          });
        }
        if (specifier === "react-dom" && REACT_DOM_CLIENT_ONLY_EXPORTS.has(name)) {
          violations.push({
            rule: "react-import-correctness", file, key: `import:react-dom:${name}`, line: lineOf(sourceFile, element),
            message: `"${name}" belongs to "react-dom/client", not "react-dom".`,
          });
        }
      }
    }
    return violations;
  },
};

const webZodMini: Rule = {
  name: "web-zod-mini",
  title: "Web app value-imports `zod/mini`, never full `zod`",
  scopes: [WEB_SRC],
  run: ({ file, sourceFile }) => {
    // `import type { ... } from "zod"` is erased at compile time and is allowed;
    // any other import, re-export, dynamic import or require of "zod" is a value import.
    let valueImport: ts.Node | undefined;
    for (const statement of sourceFile.statements) {
      if (ts.isImportDeclaration(statement) && isZodModule(statement.moduleSpecifier)) {
        if (statement.importClause?.isTypeOnly !== true) valueImport ??= statement;
      }
      if (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined
        && isZodModule(statement.moduleSpecifier)) {
        valueImport ??= statement;
      }
    }
    walkAst(sourceFile, (node) => {
      if (valueImport !== undefined || !ts.isCallExpression(node) || node.arguments.length === 0) return;
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      if ((isDynamicImport || isRequire) && isZodModule(node.arguments[0]!)) valueImport = node;
    });
    if (valueImport === undefined) return [];
    return [{
      rule: "web-zod-mini", file, key: "value-import:zod", line: lineOf(sourceFile, valueImport),
      message: "Value-import \"zod/mini\" (or schemas from @snc/shared) in apps/web; full \"zod\" bloats the client bundle.",
    }];
  },
};

const structuralConventions: Rule = {
  name: "structural-conventions",
  title: "Route files use .routes.ts within the line ceiling; schema files use .schema.ts",
  scopes: [API_ROUTES, API_SCHEMA],
  run: ({ file, lineCount }) => {
    const violations: Violation[] = [];
    const name = basename(file);
    if (file.startsWith(`${API_ROUTES}/`) && name !== "index.ts") {
      if (!name.endsWith(".routes.ts")) {
        violations.push({
          rule: "structural-conventions", file, key: "route-suffix", line: 1,
          message: `Route file "${name}" must use the ".routes.ts" suffix.`,
        });
      }
      if (lineCount > ROUTE_FILE_LINE_CEILING) {
        violations.push({
          rule: "structural-conventions", file, key: "route-line-ceiling", line: 1,
          message: `Route file has ${lineCount} lines; the ceiling is ${ROUTE_FILE_LINE_CEILING} (target 400). Move business logic into services.`,
        });
      }
    }
    if (file.startsWith(`${API_SCHEMA}/`) && name !== "index.ts" && !name.endsWith(".schema.ts")) {
      violations.push({
        rule: "structural-conventions", file, key: "schema-suffix", line: 1,
        message: `Schema file "${name}" must use the ".schema.ts" suffix (one domain per file).`,
      });
    }
    return violations;
  },
};

const jsxImgAlt: Rule = {
  name: "jsx-img-alt",
  title: "Every JSX <img> declares an alt attribute",
  scopes: [WEB_SRC],
  run: ({ file, sourceFile }) => {
    if (!file.endsWith(".tsx")) return [];
    const violations: Violation[] = [];
    let ordinal = 0;
    walkAst(sourceFile, (node) => {
      const isImg = (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))
        && node.tagName.getText(sourceFile) === "img";
      if (!isImg) return;
      const index = ordinal;
      ordinal += 1;
      const hasAlt = node.attributes.properties.some(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(sourceFile) === "alt",
      );
      if (!hasAlt) {
        violations.push({
          rule: "jsx-img-alt", file, key: `img[${index}]`, line: lineOf(sourceFile, node),
          message: "<img> is missing an alt attribute (use alt=\"\" for decorative images).",
        });
      }
    });
    return violations;
  },
};

export const routeValidatorImport: Rule = {
  name: "route-validator-import",
  title: "API routes import validator from the shared error-envelope wrapper",
  scopes: [API_ROUTES],
  run: ({ file, sourceFile }) => {
    const violations: Violation[] = [];
    for (const statement of sourceFile.statements) {
      if (!ts.isImportDeclaration(statement) || statement.importClause === undefined) continue;
      if (!ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== "hono-openapi") continue;
      const bindings = statement.importClause.namedBindings;
      if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
      for (const element of bindings.elements) {
        const importedName = element.propertyName?.text ?? element.name.text;
        if (importedName !== "validator") continue;
        violations.push({
          rule: "route-validator-import",
          file,
          key: "import:hono-openapi:validator",
          line: lineOf(sourceFile, element),
          message: "Import validator from ../lib/validator.js so schema failures use the documented error envelope.",
        });
      }
    }
    return violations;
  },
};

/**
 * A function is an exported `function` declaration, or an exported `const`
 * initialised with an arrow function or a function expression (how most of the
 * services are written). A statement's JSDoc covers only its first declarator,
 * matching how the editor attaches it.
 */
export const alwaysTierJsdoc: Rule = {
  name: "always-tier-jsdoc",
  title: "Exported functions in @snc/shared and API services carry a JSDoc block",
  scopes: [SHARED_SRC, API_SERVICES],
  run: ({ file, text, sourceFile }) => {
    if (basename(file) === "index.ts") return [];
    const violations: Violation[] = [];
    const record = (node: ts.Node, name: string): void => {
      violations.push({
        rule: "always-tier-jsdoc", file, key: `fn:${name}`, line: lineOf(sourceFile, node),
        message: `Exported function "${name}" needs a leading /** ... */ block stating its contract.`,
      });
    };
    walkAst(sourceFile, (node) => {
      if (ts.isFunctionDeclaration(node)) {
        if (node.body !== undefined && isExported(node) && !hasLeadingJsdoc(text, node)) {
          record(node, node.name?.text ?? "anonymous");
        }
        return;
      }
      if (!ts.isVariableStatement(node) || !isExported(node)) return;
      for (const [index, declaration] of node.declarationList.declarations.entries()) {
        const { initializer } = declaration;
        if (initializer === undefined || !(ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))) continue;
        const documented = hasLeadingJsdoc(text, declaration) || (index === 0 && hasLeadingJsdoc(text, node));
        if (!documented) record(node, declaration.name.getText(sourceFile));
      }
    });
    return violations;
  },
};

const RULES: readonly Rule[] = [
  nodeBuiltinProtocol,
  reactImportCorrectness,
  webZodMini,
  structuralConventions,
  jsxImgAlt,
  routeValidatorImport,
  alwaysTierJsdoc,
];

// ── Engine ──

function baselineKey(entry: Pick<Violation, "rule" | "file" | "key">): string {
  return `${entry.rule}|${entry.file}|${entry.key}`;
}

/** Locale-independent string comparison so output and baseline order are stable everywhere. */
function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareForDisplay(a: Violation, b: Violation): number {
  return compareStrings(a.rule, b.rule) || compareStrings(a.file, b.file) || a.line - b.line;
}

function compareForBaseline(a: BaselineEntry, b: BaselineEntry): number {
  return compareStrings(a.rule, b.rule) || compareStrings(a.file, b.file) || compareStrings(a.key, b.key);
}

function runRules(): CheckResult {
  const files = collectScopedFiles();
  const found: Violation[] = [];
  for (const file of files) {
    const parsed = parseFile(file);
    for (const rule of RULES) {
      if (inScope(file, rule.scopes)) found.push(...rule.run(parsed));
    }
  }
  found.sort(compareForDisplay);

  const baseline = loadBaseline();
  const baselinedKeys = new Set(baseline.entries.map(baselineKey));
  const foundKeys = new Set(found.map(baselineKey));
  return {
    filesChecked: files.length,
    found,
    baselined: found.filter((violation) => baselinedKeys.has(baselineKey(violation))),
    fresh: found.filter((violation) => !baselinedKeys.has(baselineKey(violation))),
    resolved: baseline.entries.filter((entry) => !foundKeys.has(baselineKey(entry))),
  };
}

function baselineDescription(): string {
  return [
    "Shrink-only baseline for scripts/check-platform-invariants.ts.",
    "Each entry is a pre-existing violation keyed by rule + file + identifier.",
    "New violations fail the check; entries here do not block unrelated work.",
    "Ratify a shrink or a deliberate legacy exception with --update-baseline.",
  ].join(" ");
}

function loadBaseline(): Baseline {
  if (!existsSync(BASELINE_PATH)) return { version: 1, description: baselineDescription(), entries: [] };
  const parsed = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Partial<Baseline>;
  return { version: 1, description: baselineDescription(), entries: Array.isArray(parsed.entries) ? parsed.entries : [] };
}

function writeBaseline(result: CheckResult): void {
  const entries: BaselineEntry[] = result.found.map(({ rule, file, key, message }) => ({
    rule, file, key, detail: message,
  }));
  entries.sort(compareForBaseline);
  const baseline: Baseline = { version: 1, description: baselineDescription(), entries };
  writeFileSync(BASELINE_PATH, `${JSON.stringify(baseline, null, 2)}\n`);
}

// ── CLI ──

function printHelp(): void {
  console.log([
    "Usage: bun scripts/check-platform-invariants.ts [--update-baseline] [--help]",
    "",
    "Deterministic lint for mechanical project conventions (read-only unless --update-baseline).",
    "",
    "Options:",
    "  --update-baseline  Rewrite scripts/platform-invariants-baseline.json from the current",
    "                     tree. Use only to ratify a deliberate shrink or legacy exception.",
    "  --help, -h         Show this help.",
    "",
    "Rules:",
    ...RULES.map((rule) => `  ${rule.name.padEnd(26)} ${rule.title}`),
    "",
    "Exit codes: 0 clean (or only baselined violations), 1 new violations, 2 usage error.",
  ].join("\n"));
}

function report(result: CheckResult): void {
  console.log(`platform-invariants: ${RULES.length} rules over ${result.filesChecked} files`);
  for (const violation of result.fresh) {
    console.log(`  NEW       ${violation.file}:${violation.line}  [${violation.rule}] ${violation.message}`);
  }
  for (const violation of result.baselined) {
    console.log(`  baselined ${violation.file}:${violation.line}  [${violation.rule}] ${violation.message}`);
  }
  for (const entry of result.resolved) {
    console.log(`  resolved  ${entry.file}  [${entry.rule}] ${entry.key} — fixed since baseline; run --update-baseline to shrink`);
  }
}

function main(argv: readonly string[]): number {
  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    return 0;
  }
  const unknown = argv.filter((arg) => arg !== "--update-baseline");
  if (unknown.length > 0) {
    console.error(`platform-invariants: unknown option(s): ${unknown.join(" ")} (see --help)`);
    return 2;
  }
  const result = runRules();
  if (argv.includes("--update-baseline")) {
    writeBaseline(result);
    const count = result.found.length;
    console.log(`platform-invariants: baseline updated with ${count} ${count === 1 ? "entry" : "entries"} (${relativeBaselinePath()})`);
    return 0;
  }
  report(result);
  const suffix = `(${result.baselined.length} baselined, ${result.resolved.length} resolved)`;
  if (result.fresh.length > 0) {
    console.log(`platform-invariants: FAIL — ${result.fresh.length} new violation${result.fresh.length === 1 ? "" : "s"} ${suffix}`);
    return 1;
  }
  console.log(`platform-invariants: OK — no new violations ${suffix}`);
  return 0;
}

function relativeBaselinePath(): string {
  return BASELINE_PATH.slice(REPO_ROOT.length + 1);
}

// The CLI runs only when this file is the entry point, so the tests under
// scripts/tests can import the rule objects without ending their own process.
if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
