import { describe, it, expect } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { StudioPhotoSlide } from "../../../../src/components/studio/studio-page-content.js";
import { STUDIO_CAROUSEL_LABEL, STUDIO_PHOTO_SLIDES } from "../../../../src/components/studio/studio-page-content.js";
import { StudioPhotoCarousel } from "../../../../src/components/studio/studio-photo-carousel.js";

// ── Fixtures ──

const PHOTO_SLIDES: readonly StudioPhotoSlide[] = [
  {
    id: "live-room-photo",
    title: "Live Room",
    caption: "The live room, tracked and treated.",
    alt: "The live room with a drum kit",
    src: "/photos/live-room.jpg",
  },
  {
    id: "control-room-photo",
    title: "Control Room",
    caption: "The control room, calibrated and ready.",
    alt: "The control room desk and monitors",
    src: "/photos/control-room.jpg",
  },
];

const getRegion = (): HTMLElement =>
  screen.getByRole("region", { name: STUDIO_CAROUSEL_LABEL });

describe("StudioPhotoCarousel", () => {
  it("labels the region as a carousel", () => {
    render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);

    expect(getRegion()).toHaveAttribute("aria-roledescription", "carousel");
  });

  it("starts on the first slide with a 1 / N counter and the first indicator current", () => {
    render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);

    expect(screen.getByText("1 / 4")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "1 of 4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to slide 1: Live Room" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByText(STUDIO_PHOTO_SLIDES[0]?.caption ?? "")).toBeInTheDocument();
  });

  it("advances with Next and wraps around with Previous", async () => {
    const user = userEvent.setup();
    render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);

    await user.click(screen.getByRole("button", { name: "Next slide" }));
    expect(screen.getByText("2 / 4")).toBeInTheDocument();
    expect(screen.getByText(STUDIO_PHOTO_SLIDES[1]?.caption ?? "")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to slide 2: Control Room" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: "Go to slide 1: Live Room" })).not.toHaveAttribute(
      "aria-current",
    );

    await user.click(screen.getByRole("button", { name: "Previous slide" }));
    await user.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(screen.getByText("4 / 4")).toBeInTheDocument();
    expect(screen.getByText(STUDIO_PHOTO_SLIDES[3]?.caption ?? "")).toBeInTheDocument();
  });

  it("jumps straight to a slide from its indicator", async () => {
    const user = userEvent.setup();
    render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);

    await user.click(screen.getByRole("button", { name: "Go to slide 3: Vocal & Mic Setup" }));

    expect(screen.getByText("3 / 4")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "3 of 4" })).toBeInTheDocument();
  });

  it("navigates with the left and right arrow keys while focus is inside the region", () => {
    render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);
    const region = getRegion();

    expect(fireEvent.keyDown(region, { key: "ArrowRight" })).toBe(false);
    expect(screen.getByText("2 / 4")).toBeInTheDocument();

    expect(fireEvent.keyDown(region, { key: "ArrowLeft" })).toBe(false);
    expect(screen.getByText("1 / 4")).toBeInTheDocument();

    fireEvent.keyDown(region, { key: "ArrowDown" });
    expect(screen.getByText("1 / 4")).toBeInTheDocument();
  });

  it("exposes only the active slide to assistive technology", () => {
    const { container } = render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);

    const slides = container.querySelectorAll('[aria-roledescription="slide"]');
    expect(slides).toHaveLength(4);
    expect(slides[0]).toHaveAttribute("aria-hidden", "false");
    expect(slides[0]).not.toHaveAttribute("inert");
    expect(slides[1]).toHaveAttribute("aria-hidden", "true");
    expect(slides[1]).toHaveAttribute("inert");
    expect(screen.getAllByRole("group", { name: /of 4/ })).toHaveLength(1);
  });

  it("renders an editorial placeholder, never a broken image, for slides without a photo", () => {
    const { container } = render(<StudioPhotoCarousel slides={STUDIO_PHOTO_SLIDES} />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getAllByText("Photo coming soon")).toHaveLength(4);
    expect(screen.getByText("Live Room")).toBeVisible();
    expect(within(getRegion()).getByText("Sessions in Action")).toBeInTheDocument();
  });

  it("renders real photos with alt text and lazy-loads every non-active slide", async () => {
    const user = userEvent.setup();
    const { container } = render(<StudioPhotoCarousel slides={PHOTO_SLIDES} />);

    const images = Array.from(container.querySelectorAll("img"));
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAccessibleName("The live room with a drum kit");
    expect(images[0]).toHaveAttribute("loading", "eager");
    expect(images[1]).toHaveAttribute("loading", "lazy");
    for (const image of images) {
      expect(image).toHaveAttribute("width");
      expect(image).toHaveAttribute("height");
      expect(image).toHaveAttribute("decoding", "async");
    }
    expect(container.textContent).not.toContain("Photo coming soon");
    expect(within(getRegion()).getAllByRole("img")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Next slide" }));

    const afterNext = Array.from(container.querySelectorAll("img"));
    expect(afterNext[0]).toHaveAttribute("loading", "lazy");
    expect(afterNext[1]).toHaveAttribute("loading", "eager");
  });

  it("renders nothing navigable when there are no slides", () => {
    render(<StudioPhotoCarousel slides={[]} />);

    expect(getRegion()).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
