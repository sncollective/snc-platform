import { describe, expect, it } from "bun:test";
import { alwaysTierJsdoc, parseSource, routeValidatorImport } from "../check-platform-invariants.ts";

const SERVICE = "apps/api/src/services/example.ts";
const SHARED = "packages/shared/src/example.ts";
const ROUTE = "apps/api/src/routes/example.routes.ts";

/** Violation keys at their line for `source` parsed as an API service module. */
function jsdocFindings(source: string, file: string = SERVICE): string[] {
  return alwaysTierJsdoc.run(parseSource(file, source)).map(({ key, line }) => `${key}@${line}`);
}

/** Violation keys at their line for `source` parsed as an API route module. */
function validatorImportFindings(source: string): string[] {
  return routeValidatorImport.run(parseSource(ROUTE, source)).map(({ key, line }) => `${key}@${line}`);
}

describe("always-tier-jsdoc", () => {
  describe("exported `function` declarations", () => {
    it("reports one that has no JSDoc block", () => {
      expect(jsdocFindings("export function toCents(dollars: number): number {\n  return dollars * 100;\n}\n")).toEqual([
        "fn:toCents@1",
      ]);
    });

    it("accepts one with a leading JSDoc block", () => {
      expect(jsdocFindings("/** Rounds a dollar amount to whole cents. */\nexport function toCents(dollars: number): number {\n  return 0;\n}\n")).toEqual([]);
    });
  });

  describe("exported arrow functions", () => {
    it("reports one that has no JSDoc block", () => {
      const source = [
        "import { err, ok } from \"./result.js\";",
        "",
        "export const toCents = (dollars: number): number => Math.round(dollars * 100);",
        "",
      ].join("\n");

      expect(jsdocFindings(source)).toEqual(["fn:toCents@3"]);
    });

    it("reports an async one that has no JSDoc block", () => {
      const source = [
        "export const loadPrice = async (id: string): Promise<Result<Price>> => {",
        "  return ok({ cents: 0 });",
        "};",
        "",
      ].join("\n");

      expect(jsdocFindings(source)).toEqual(["fn:loadPrice@1"]);
    });

    it("reports one in @snc/shared as well", () => {
      expect(jsdocFindings("export const toCents = (): number => 0;\n", SHARED)).toEqual(["fn:toCents@1"]);
    });

    it("accepts one with a leading JSDoc block", () => {
      const source = [
        "/** Rounds a dollar amount to whole cents, half away from zero. */",
        "export const toCents = (dollars: number): number => Math.round(dollars * 100);",
        "",
      ].join("\n");

      expect(jsdocFindings(source)).toEqual([]);
    });

    it("treats a plain comment as no contract block", () => {
      const source = [
        "// Rounds a dollar amount to whole cents.",
        "export const toCents = (dollars: number): number => Math.round(dollars * 100);",
        "",
      ].join("\n");

      expect(jsdocFindings(source)).toEqual(["fn:toCents@2"]);
    });

    it("reports an exported function expression the same way", () => {
      expect(jsdocFindings("export const toCents = function (dollars: number): number {\n  return 0;\n};\n")).toEqual([
        "fn:toCents@1",
      ]);
    });

    it("lets a statement's JSDoc cover only its first function, as the editor does", () => {
      const documented = [
        "/** Splits whole cents into a dollar part and a cent part. */",
        "export const splitCents = (cents: number): [number, number] => [0, cents],",
        "  /** Joins them again. */",
        "  joinCents = ([dollars, cents]: [number, number]): number => dollars * 100 + cents;",
        "",
      ].join("\n");
      const undocumented = [
        "/** Splits whole cents into a dollar part and a cent part. */",
        "export const splitCents = (cents: number): [number, number] => [0, cents],",
        "  joinCents = ([dollars, cents]: [number, number]): number => dollars * 100 + cents;",
        "",
      ].join("\n");

      expect(jsdocFindings(documented)).toEqual([]);
      expect(jsdocFindings(undocumented)).toEqual(["fn:joinCents@2"]);
    });
  });

  describe("what it leaves alone", () => {
    it("ignores arrow functions that are not exported", () => {
      const source = [
        "const toCents = (dollars: number): number => Math.round(dollars * 100);",
        "",
        "export function price(dollars: number): number {",
        "  const inner = (): number => toCents(dollars);",
        "  return inner();",
        "}",
        "",
      ].join("\n");

      expect(jsdocFindings(source)).toEqual(["fn:price@3"]);
    });

    it("ignores exported constants that are not functions", () => {
      const source = [
        "export const MAX_CENTS = 99_999;",
        "export const PriceSchema = z.object({ cents: z.number().int() });",
        "",
      ].join("\n");

      expect(jsdocFindings(source)).toEqual([]);
    });

    it("ignores index.ts barrels", () => {
      expect(jsdocFindings("export const toCents = (): number => 0;\n", "apps/api/src/services/playout/index.ts")).toEqual([]);
    });
  });
});

describe("route-validator-import", () => {
  it("reports a direct validator import from hono-openapi", () => {
    const source = 'import { describeRoute, validator } from "hono-openapi";\n';

    expect(validatorImportFindings(source)).toEqual(["import:hono-openapi:validator@1"]);
  });

  it("reports an aliased validator import from hono-openapi", () => {
    const source = 'import { validator as openApiValidator } from "hono-openapi";\n';

    expect(validatorImportFindings(source)).toEqual(["import:hono-openapi:validator@1"]);
  });

  it("accepts the shared validator wrapper alongside hono-openapi documentation helpers", () => {
    const source = [
      'import { describeRoute, resolver } from "hono-openapi";',
      'import { validator } from "../lib/validator.js";',
      "",
    ].join("\n");

    expect(validatorImportFindings(source)).toEqual([]);
  });
});
