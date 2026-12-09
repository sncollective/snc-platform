import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { logClientError } from "../../../../src/lib/client-logger.js";
import { AccessDeniedError } from "../../../../src/lib/errors.js";

// ── Mocks ──

vi.mock("../../../../src/lib/client-logger.js", () => ({
  logClientError: vi.fn(),
}));

// ── Component Under Test ──

const { RouteErrorBoundary } = await import(
  "../../../../src/components/error/route-error-boundary.js"
);

// ── Tests ──

describe("RouteErrorBoundary", () => {
  beforeEach(() => {
    vi.mocked(logClientError).mockClear();
  });

  it("renders 403 for AccessDeniedError", () => {
    const error = new AccessDeniedError();
    render(<RouteErrorBoundary error={error} reset={vi.fn()} />);

    expect(screen.getByText("403")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Access denied" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You don't have permission to view this page."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });

  it("renders fixed copy with retry for other errors, logging the message instead", () => {
    const error = new Error("connect ECONNREFUSED 10.0.0.5:5432");
    const reset = vi.fn();
    render(<RouteErrorBoundary error={error} reset={reset} />);

    expect(screen.getByText("500")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Something went wrong" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("An unexpected error occurred. Please try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/ECONNREFUSED/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(logClientError).toHaveBeenCalledTimes(1);
    expect(logClientError).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "error-boundary",
        location: "RouteErrorBoundary",
        error: "connect ECONNREFUSED 10.0.0.5:5432",
        errorType: "Error",
      }),
    );
  });

  it("shows fallback message for non-Error throws", () => {
    const error = "string error" as unknown as Error;
    render(<RouteErrorBoundary error={error} reset={vi.fn()} />);

    expect(
      screen.getByText("An unexpected error occurred. Please try again."),
    ).toBeInTheDocument();
  });
});
