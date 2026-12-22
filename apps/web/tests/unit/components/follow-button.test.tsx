import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// ── Hoisted Mocks ──

const { mockApiGet, mockApiMutate } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiMutate: vi.fn(),
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
  apiMutate: mockApiMutate,
}));

// ── Import component under test (after mocks) ──

import { FollowButton } from "../../../src/components/creator/follow-button.js";

// ── Helpers ──

function defaultStatus(overrides?: { isFollowing?: boolean; followerCount?: number }) {
  return {
    isFollowing: overrides?.isFollowing ?? false,
    followerCount: overrides?.followerCount ?? 0,
  };
}

// ── Test Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  mockApiGet.mockResolvedValue(defaultStatus());
  mockApiMutate.mockResolvedValue(undefined);
});

// ── Tests ──

describe("FollowButton", () => {
  it("renders Follow button when not following", async () => {
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: false }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Follow" })).toBeInTheDocument();
    });
  });

  it("renders Following button when already following", async () => {
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: true, followerCount: 5 }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Following" })).toBeInTheDocument();
    });
  });

  it("shows follower count when count is greater than zero", async () => {
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: false, followerCount: 42 }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);
    await waitFor(() => {
      expect(screen.getByText("42")).toBeInTheDocument();
    });
  });

  it("does not show follower count when count is zero", async () => {
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: false, followerCount: 0 }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Follow" })).toBeInTheDocument();
      expect(screen.queryByText("0")).toBeNull();
    });
  });

  it("keeps the unavailable action in the tab order for unauthenticated users without calling the follow API", async () => {
    const user = userEvent.setup();
    render(<FollowButton creatorId="creator-1" isAuthenticated={false} />);

    const button = await screen.findByRole("button", { name: "Follow" });
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(mockApiGet).not.toHaveBeenCalled();

    await user.tab();
    expect(button).toHaveFocus();
    await user.click(button);
    expect(mockApiMutate).not.toHaveBeenCalled();
  });

  it("shows sign in hint title for unauthenticated users without firing a 401 request", async () => {
    render(<FollowButton creatorId="creator-1" isAuthenticated={false} />);
    await waitFor(() => {
      const button = screen.getByRole("button", { name: "Follow" });
      expect(button).toHaveAttribute("title", "Sign in to follow");
    });
    expect(mockApiGet).not.toHaveBeenCalled();
  });

  it("keeps the signed-out control at full contrast: muted ink, no opacity fade", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../../../src/components/creator/follow-button.module.css"),
      "utf-8",
    );
    const signedOut = css.match(/\.button\[aria-disabled="true"\]\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(signedOut).toContain("color: var(--color-text-muted);");
    expect(signedOut).toContain("border-color: var(--color-text-muted);");
    // No rule in this module fades the control; the only dimming left is the shared `:disabled`
    // treatment while a follow or unfollow request is in flight.
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/(^|[;{])\s*opacity\s*:/);
  });

  it("keeps the signed-in Following hover paired: accent-hover fill under on-accent ink", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../../../src/components/creator/follow-button.module.css"),
      "utf-8",
    );
    // The shared outline hover rule (specificity 0,4,0) repaints to --color-accent-bg while the
    // filled control keeps --color-on-accent ink (~1.28:1). This rule must out-specify it, so the
    // selector itself is pinned, not just the declarations.
    const hover = css.match(
      /\.button\.following:hover:not\(:disabled\):not\(\[aria-disabled="true"\]\)\s*\{([^}]*)\}/,
    )?.[1];
    expect(hover, "the .button.following hover rule should exist").toBeDefined();
    expect(hover).toContain("background: var(--color-accent-hover);");
    expect(hover).toContain("border-color: var(--color-accent-hover);");
    expect(hover).toContain("color: var(--color-on-accent);");
  });

  it("degrades cleanly if the authenticated follow-status check rejects", async () => {
    mockApiGet.mockRejectedValueOnce(new Error("Unauthorized"));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);
    expect(await screen.findByRole("button", { name: "Follow" })).toBeInTheDocument();
  });

  it("optimistically increments count when following", async () => {
    const user = userEvent.setup();
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: false, followerCount: 3 }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Follow" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Following" })).toBeInTheDocument();
      expect(screen.getByText("4")).toBeInTheDocument();
    });
  });

  it("optimistically decrements count when unfollowing", async () => {
    const user = userEvent.setup();
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: true, followerCount: 5 }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Following" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Following" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Follow" })).toBeInTheDocument();
      expect(screen.getByText("4")).toBeInTheDocument();
    });
  });

  it("calls DELETE endpoint when unfollowing", async () => {
    const user = userEvent.setup();
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: true, followerCount: 1 }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Following" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Following" }));

    await waitFor(() => {
      expect(mockApiMutate).toHaveBeenCalledWith(
        "/api/creators/creator-1/follow",
        { method: "DELETE" },
      );
    });
  });

  it("calls POST endpoint when following", async () => {
    const user = userEvent.setup();
    mockApiGet.mockResolvedValue(defaultStatus({ isFollowing: false }));
    render(<FollowButton creatorId="creator-1" isAuthenticated={true} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Follow" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => {
      expect(mockApiMutate).toHaveBeenCalledWith(
        "/api/creators/creator-1/follow",
        { method: "POST" },
      );
    });
  });
});
