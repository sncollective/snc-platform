import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const SECURITY_TXT_PATH = resolve(import.meta.dirname, "../../public/.well-known/security.txt");

describe("security.txt", () => {
  it("publishes the required RFC 9116 disclosure fields with a valid UTC expiry", () => {
    const securityTxt = readFileSync(SECURITY_TXT_PATH, "utf8");

    expect(securityTxt).toBe([
      "Contact: mailto:admin@s-nc.org",
      "Preferred-Languages: en",
      "Canonical: https://s-nc.org/.well-known/security.txt",
      "Expires: 2027-12-31T23:59:59.000Z",
      "",
    ].join("\n"));

    const expires = /^Expires: (.+)$/m.exec(securityTxt)?.[1];
    expect(Number.isNaN(Date.parse(expires ?? ""))).toBe(false);
  });
});
