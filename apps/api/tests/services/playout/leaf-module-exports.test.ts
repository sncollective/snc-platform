import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as ts from "typescript";
import { describe, expect, it } from "vitest";

// ── Constants ──

const REPO_ROOT = fileURLToPath(new URL("../../../../../", import.meta.url));
const LEAF_DIR = "apps/api/src/services/playout";
/** A leaf module's consumers: the API source and the tests that exercise it. */
const CONSUMER_ROOTS: readonly string[] = ["apps/api/src", "apps/api/tests"];

// ── Helpers ──

/** Every TypeScript file under a repo-relative directory. */
const sourceFilesUnder = (relativeDir: string): string[] => {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir).sort()) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (/\.ts$/.test(entry) && !entry.endsWith(".d.ts")) {
        out.push(path);
      }
    }
  };
  walk(resolve(REPO_ROOT, relativeDir));
  return out;
};

/**
 * The source file a relative specifier names, without its extension. Sources
 * import each other by emitted name (`./x.js`); on disk the `.ts` file exists.
 */
const toModulePath = (fromFile: string, specifier: string): string | undefined =>
  specifier.startsWith(".")
    ? resolve(dirname(fromFile), specifier).replace(/\.[cm]?js$/, "")
    : undefined;

/** Names a leaf module exports: declared with `export`, or listed in a local `export { … }`. */
const exportedNames = (sourceFile: ts.SourceFile): string[] => {
  const names: string[] = [];
  for (const statement of sourceFile.statements) {
    const isExported =
      ts.canHaveModifiers(statement) &&
      ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) === true;
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) names.push(element.name.text);
    } else if (isExported && ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) names.push(declaration.name.text);
      }
    } else if (
      isExported &&
      (ts.isFunctionDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement)) &&
      statement.name !== undefined
    ) {
      names.push(statement.name.text);
    }
  }
  return names;
};

type NamedBindings =
  | ts.NamedImports
  | ts.NamedExports
  | ts.ObjectBindingPattern
  | ts.NamespaceImport;

/** Stands in for every name, so a namespace import counts as a consumer of them all. */
const EVERY_NAME = "*";

/**
 * `<module, name>` pairs an import binds: a static import, a re-export, a
 * namespace import (as `EVERY_NAME`) or a destructured dynamic import.
 */
const importedNames = (sourceFile: ts.SourceFile): Array<[module: string, name: string]> => {
  const pairs: Array<[string, string]> = [];
  const collect = (specifier: ts.Expression | undefined, names: Iterable<string>): void => {
    if (specifier === undefined || !ts.isStringLiteralLike(specifier)) return;
    const module = toModulePath(sourceFile.fileName, specifier.text);
    if (module === undefined) return;
    for (const name of names) pairs.push([module, name]);
  };
  /** Names bound by an import clause, a re-export clause or a destructuring pattern. */
  const boundNames = (bindings: NamedBindings): string[] =>
    ts.isNamespaceImport(bindings)
      ? [EVERY_NAME]
      : bindings.elements.flatMap((element) =>
          ts.isImportSpecifier(element) || ts.isExportSpecifier(element)
            ? [(element.propertyName ?? element.name).text]
            : ts.isIdentifier(element.name)
              ? [element.name.text]
              : [],
        );

  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement)) {
      collect(statement.moduleSpecifier, statement.importClause?.namedBindings === undefined ? [] : boundNames(statement.importClause.namedBindings));
    } else if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      collect(statement.moduleSpecifier, boundNames(statement.exportClause));
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer !== undefined &&
      ts.isAwaitExpression(node.initializer)
    ) {
      const importCall = node.initializer.expression;
      if (ts.isCallExpression(importCall) && importCall.expression.kind === ts.SyntaxKind.ImportKeyword) {
        collect(importCall.arguments[0], boundNames(node.name));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return pairs;
};

// ── Tests ──

describe("playout leaf modules", () => {
  it("export only names that another module imports", () => {
    // An export nothing imports is dead: it has no caller to keep it honest and
    // no test that fails when it drifts from the code it was extracted from.
    const consumers = new Set<string>();
    for (const root of CONSUMER_ROOTS) {
      for (const file of sourceFilesUnder(root)) {
        const sourceFile = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
        for (const [module, name] of importedNames(sourceFile)) consumers.add(`${module}|${name}`);
      }
    }

    const leaves = sourceFilesUnder(LEAF_DIR);
    const orphans = leaves.flatMap((file) => {
      const sourceFile = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
      const module = file.replace(/\.ts$/, "");
      return exportedNames(sourceFile).filter(
        (name) => !consumers.has(`${module}|${name}`) && !consumers.has(`${module}|${EVERY_NAME}`),
      )
        .map((name) => `${relative(REPO_ROOT, file)}: ${name}`);
    });

    // A walk that found neither leaf modules nor imports would prove nothing.
    expect(leaves.length).toBeGreaterThan(0);
    expect(consumers.size).toBeGreaterThan(0);
    expect(orphans).toEqual([]);
  });
});
