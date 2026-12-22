import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { FediverseAddress } from "../../../src/components/federation/fediverse-address.js";

describe("FediverseAddress", () => {
  it("shows the full address and copies it on request", async () => {
    // user-event's clipboard stub stands in for the browser clipboard.
    const user = userEvent.setup();

    render(<FediverseAddress handle="maya-chen" domain="s-nc.org" size="sm" />);

    expect(screen.getByText("@maya-chen@s-nc.org")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy @maya-chen@s-nc.org" }));
    expect(await navigator.clipboard.readText()).toBe("@maya-chen@s-nc.org");
    expect(await screen.findByRole("button", { name: "Copied!" })).toBeInTheDocument();
  });

  it("hugs its address instead of stretching across a column parent", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../../../src/components/federation/fediverse-address.module.css"),
      "utf-8",
    );
    const pill = css.match(/\.pill\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(pill).toContain("width: fit-content;");
    expect(pill).toContain("max-width: 100%;");
  });
});
