// @ts-expect-error Node's fs module is provided by the Vitest runtime for this substrate test.
import { existsSync, readFileSync } from "node:fs";

import * as ts from "typescript";
import { describe, expect, it } from "vitest";

// ── Constants ──

const SRC_DIR = new URL("../src/", import.meta.url);
const PRODUCTION_ENTRY = new URL("index.ts", SRC_DIR).href;

/** Packages installed only for tests; a production install omits them. */
const TEST_ONLY_PACKAGES: readonly string[] = ["vitest"];

// ── Types ──

interface ReachableModule {
  /** The file that first imported this one; undefined for the entry itself. */
  readonly importedBy: string | undefined;
  /** Every module specifier this file references. */
  readonly specifiers: readonly string[];
}

// ── Helpers ──

/** A source file's `file:` URL relative to `src/`, for messages. */
const displayPath = (file: string): string => file.slice(SRC_DIR.href.length);

/** The module specifiers a source file references: imports, re-exports, dynamic `import()` and `require()`. */
const moduleSpecifiers = (file: string): readonly string[] => {
  const scriptKind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    file,
    readFileSync(new URL(file), "utf8"),
    ts.ScriptTarget.Latest,
    false,
    scriptKind,
  );
  const specifiers = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
    const { moduleSpecifier } = statement;
    if (moduleSpecifier !== undefined && ts.isStringLiteralLike(moduleSpecifier)) {
      specifiers.add(moduleSpecifier.text);
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      const argument = node.arguments[0];
      if ((isDynamicImport || isRequire) && argument !== undefined && ts.isStringLiteralLike(argument)) {
        specifiers.add(argument.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return [...specifiers];
};

/**
 * The source file a relative specifier names, or undefined when the specifier names an installed
 * package or no file on disk (the walk cannot follow it). Sources import each other by emitted name
 * (`./x.js`); on disk the `.ts` file exists.
 */
const resolveInPackage = (fromFile: string, specifier: string): string | undefined => {
  if (!specifier.startsWith(".")) return undefined;
  const base = new URL(specifier.replace(/\.[cm]?js$/, ""), fromFile).href;
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((candidate) => existsSync(new URL(candidate)));
};

/** Walk the import graph from `entry`: every reachable file, what imported it and what it references. */
const reachableFrom = (entry: string): ReadonlyMap<string, ReachableModule> => {
  const graph = new Map<string, ReachableModule>();
  const visit = (file: string, importedBy: string | undefined): void => {
    if (graph.has(file)) return;
    const specifiers = moduleSpecifiers(file);
    graph.set(file, { importedBy, specifiers });
    for (const specifier of specifiers) {
      const target = resolveInPackage(file, specifier);
      if (target !== undefined) visit(target, file);
    }
  };
  visit(entry, undefined);
  return graph;
};

const isTestOnly = (specifier: string): boolean =>
  TEST_ONLY_PACKAGES.some((pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`));

/** The import chain from the production entry to `file`, ending in `leaf`, for failure messages. */
const importChain = (graph: ReadonlyMap<string, ReachableModule>, file: string, leaf: string): string => {
  const chain = [leaf];
  for (let cursor: string | undefined = file; cursor !== undefined; cursor = graph.get(cursor)?.importedBy) {
    chain.unshift(displayPath(cursor));
  }
  return chain.join(" → ");
};

// ── Tests ──

describe("@snc/shared production entry", () => {
  it("reaches no module that imports a test-only package", () => {
    const graph = reachableFrom(PRODUCTION_ENTRY);
    // A walk that never left the entry file would prove nothing.
    expect(graph.size).toBeGreaterThan(1);

    const offenders = [...graph].flatMap(([file, { specifiers }]) =>
      specifiers
        .filter(isTestOnly)
        .map((specifier) => importChain(graph, file, `"${specifier}"`)),
    );

    expect(offenders).toEqual([]);
  });
});
