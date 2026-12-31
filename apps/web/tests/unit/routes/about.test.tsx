import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

const AboutPage = extractRouteComponent(() => import("../../../src/routes/about.js"));

describe("AboutPage Personnel section", () => {
  it("renders all three board members with Madeline's updated Studio Manager role", () => {
    render(<AboutPage />);

    expect(screen.getByText("Kevin Cook")).toBeInTheDocument();
    expect(screen.getByText("Doug Wooldridge")).toBeInTheDocument();
    expect(screen.getByText("Madeline Cook")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Manager (Studio, Business, Press, and Booking), Artists and Repertoire",
      ),
    ).toBeInTheDocument();
  });

  it("renders Madeline's portrait with a WebP source and image loading attributes", () => {
    render(<AboutPage />);

    const portrait = screen.getByRole("img", { name: "Madeline Cook" });
    expect(portrait).toHaveAttribute("src", "/images/team/madeline-cook.jpg");
    expect(portrait).toHaveAttribute("width", "64");
    expect(portrait).toHaveAttribute("height", "64");
    expect(portrait).toHaveAttribute("loading", "lazy");
    expect(portrait).toHaveAttribute("decoding", "async");

    const source = portrait.previousElementSibling;
    expect(source?.tagName).toBe("SOURCE");
    expect(source).toHaveAttribute("type", "image/webp");
    expect(source).toHaveAttribute("srcset", "/images/team/madeline-cook.webp");
  });

  it("renders accessible initials placeholders and no portraits for Kevin and Doug", () => {
    render(<AboutPage />);

    for (const [name, initials] of [
      ["Kevin Cook", "KC"],
      ["Doug Wooldridge", "DW"],
    ] as const) {
      const card = screen.getByText(name).closest("li");
      expect(card).not.toBeNull();
      expect(within(card!).getByText(initials)).toHaveAttribute("aria-hidden", "true");
      expect(within(card!).queryByRole("img")).toBeNull();
    }
  });

  it("renders no bio toggles for members without a bio", () => {
    render(<AboutPage />);

    expect(screen.queryByRole("button", { name: /Kevin Cook/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Doug Wooldridge/i })).toBeNull();
    expect(screen.getAllByRole("button", { name: /bio/i })).toHaveLength(1);
  });

  it("keeps Madeline's bio collapsed by default and toggles open and closed with verbatim copy", async () => {
    const user = userEvent.setup();
    render(<AboutPage />);

    const trigger = screen.getByRole("button", {
      name: "Read bio for Madeline Cook",
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    const bioText = screen.getByText(/spent over a decade embracing the local music scene/);
    expect(bioText).not.toBeVisible();

    await user.click(trigger);

    await waitFor(() => {
      expect(trigger).toHaveAttribute("aria-expanded", "true");
    });
    expect(trigger).toHaveAccessibleName("Hide bio for Madeline Cook");
    expect(bioText).toBeVisible();
    expect(
      screen.getByText(/Before joining S\/NC, Madeline built a career in education\./),
    ).toBeVisible();
    expect(
      screen.getByText(/help musicians rise above the noise\./),
    ).toBeVisible();

    const bookingLink = screen.getByRole("link", { name: "booking@s-nc.org" });
    expect(bookingLink).toBeVisible();
    expect(bookingLink).toHaveAttribute("href", "mailto:booking@s-nc.org");
    expect(bookingLink.parentElement).toHaveTextContent(
      "Contact Madeline at booking@s-nc.org.",
    );

    await user.click(trigger);

    await waitFor(() => {
      expect(trigger).toHaveAttribute("aria-expanded", "false");
    });
    expect(trigger).toHaveAccessibleName("Read bio for Madeline Cook");
    expect(bioText).not.toBeVisible();
  });

  it("does not render a nested <main> landmark inside the route component", () => {
    const { container } = render(<AboutPage />);

    expect(container.querySelector("main")).toBeNull();
    const personnelSection = screen
      .getByRole("heading", { level: 2, name: "Personnel" })
      .closest("section");
    expect(personnelSection).not.toBeNull();
    expect(within(personnelSection!).getAllByRole("listitem")).toHaveLength(3);
  });

  it("places Studio inquiry callbacks after What we offer and after Personnel", () => {
    render(<AboutPage />);

    const inquiryLinks = screen.getAllByRole("link", {
      name: "Submit a Studio inquiry",
    });
    expect(inquiryLinks).toHaveLength(2);
    for (const link of inquiryLinks) {
      expect(link).toHaveAttribute("href", "/studio/inquire");
    }

    const whatWeOffer = screen.getByRole("region", { name: "What we offer" });
    const philosophy = screen
      .getByRole("heading", { level: 2, name: "Philosophy" })
      .closest("section");
    const strip = screen.getByRole("complementary", { name: "S/NC Studio inquiry" });
    expect(within(strip).getByRole("link", { name: "Submit a Studio inquiry" })).toBe(
      inquiryLinks[0],
    );
    expect(
      whatWeOffer.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      strip.compareDocumentPosition(philosophy!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const personnel = screen
      .getByRole("heading", { level: 2, name: "Personnel" })
      .closest("section");
    const callout = screen
      .getByRole("heading", { level: 2, name: "Work with S/NC Studio" })
      .closest("section");
    const furtherReading = screen
      .getByRole("heading", { level: 2, name: "Further Reading" })
      .closest("section");
    expect(within(callout!).getByRole("link", { name: "Submit a Studio inquiry" })).toBe(
      inquiryLinks[1],
    );
    expect(
      personnel!.compareDocumentPosition(callout!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      callout!.compareDocumentPosition(furtherReading!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
