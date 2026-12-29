import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../../helpers/router-mock.js";

const { mockApiGet, mockApiMutate, mockInvalidate, mockRefetchSession, mockClearFounderDraft } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiMutate: vi.fn(),
  mockInvalidate: vi.fn(),
  mockRefetchSession: vi.fn(),
  mockClearFounderDraft: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useRouter: () => ({ invalidate: mockInvalidate }) }),
);
vi.mock("../../../../src/lib/auth.js", () => ({
  useSession: () => ({ refetch: mockRefetchSession }),
}));
vi.mock("../../../../src/lib/founder-draft.js", () => ({
  clearFounderDraft: mockClearFounderDraft,
}));
vi.mock("../../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
  apiMutate: mockApiMutate,
  throwIfNotOk: vi.fn(async (response: Response) => {
    if (!response.ok) throw new Error("Export failed");
  }),
}));

import { PrivacyDataSettings } from "../../../../src/components/settings/privacy-data-settings.js";

beforeEach(() => {
  mockApiGet.mockResolvedValue({ hasPassword: true });
  mockApiMutate.mockResolvedValue({ deleted: true });
  mockRefetchSession.mockResolvedValue(undefined);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:privacy") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("PrivacyDataSettings", () => {
  it("downloads the JSON attachment and explains unverified-email omission", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{\"schemaVersion\":\"1.0\"}", {
      status: 200,
      headers: { "Content-Disposition": "attachment; filename=\"snc-data-export-2026-01-02.json\"" },
    })));
    render(<PrivacyDataSettings emailVerified={false} />);

    expect(screen.getByText(/mailing-list and Studio inquiry records are not included/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Download my data" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Your JSON export is ready");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:privacy");
  });

  it("requires DELETE and a password before submitting account erasure", async () => {
    const user = userEvent.setup();
    render(<PrivacyDataSettings emailVerified />);
    await user.click(screen.getByRole("button", { name: "Delete account" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Asset-sharing grants you created are revoked/)).toBeInTheDocument();
    expect(screen.getByText(/pseudonymous privacy-request log/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Permanently delete my account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Type DELETE exactly");
    expect(mockApiMutate).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await user.click(screen.getByRole("button", { name: "Permanently delete my account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your current password");

    await user.type(screen.getByLabelText("Current password"), "test-password");
    await user.click(screen.getByRole("button", { name: "Permanently delete my account" }));

    expect(mockApiMutate).toHaveBeenCalledExactlyOnceWith("/api/me/delete", {
      body: { confirmation: "DELETE", password: "test-password" },
    });
    expect(mockClearFounderDraft).toHaveBeenCalledOnce();
    expect(mockRefetchSession).toHaveBeenCalledExactlyOnceWith({ query: { disableCookieCache: true } });
    expect(mockInvalidate).toHaveBeenCalledOnce();
  });

  it("uses fresh-session guidance instead of a password field for passwordless accounts", async () => {
    mockApiGet.mockResolvedValue({ hasPassword: false });
    const user = userEvent.setup();
    render(<PrivacyDataSettings emailVerified />);
    await user.click(screen.getByRole("button", { name: "Delete account" }));

    expect(await screen.findByText(/created within the last 10 minutes/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await user.click(screen.getByRole("button", { name: "Permanently delete my account" }));
    expect(mockApiMutate).toHaveBeenCalledWith("/api/me/delete", {
      body: { confirmation: "DELETE" },
    });
  });
});
