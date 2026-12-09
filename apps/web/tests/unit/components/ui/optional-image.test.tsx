import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OptionalImage } from "../../../../src/components/ui/optional-image.js";

describe("OptionalImage", () => {
  it("renders an image with srcSet and sizes when provided", () => {
    const { container } = render(
      <OptionalImage
        src="/images/creator.jpg"
        alt="Creator portrait"
        className="portrait"
        placeholderClassName="portrait-placeholder"
        srcSet="/images/creator.jpg 1x, /images/creator@2x.jpg 2x"
        sizes="(max-width: 640px) 100vw, 320px"
      />,
    );

    const image = container.querySelector("img");
    expect(image).toHaveAttribute("src", "/images/creator.jpg");
    expect(image).toHaveAttribute(
      "srcSet",
      "/images/creator.jpg 1x, /images/creator@2x.jpg 2x",
    );
    expect(image).toHaveAttribute("sizes", "(max-width: 640px) 100vw, 320px");
  });

  it("omits srcSet and sizes attributes when they are null", () => {
    const { container } = render(
      <OptionalImage
        src="/images/creator.jpg"
        alt="Creator portrait"
        className="portrait"
        placeholderClassName="portrait-placeholder"
        srcSet={null}
        sizes={null}
      />,
    );

    const image = container.querySelector("img");
    expect(image).not.toHaveAttribute("srcSet");
    expect(image).not.toHaveAttribute("sizes");
  });

  it("renders the placeholder and ignores responsive image attributes when src is null", () => {
    const { container } = render(
      <OptionalImage
        src={null}
        alt="Creator portrait"
        className="portrait"
        placeholderClassName="portrait-placeholder"
        srcSet="/images/creator.jpg 1x, /images/creator@2x.jpg 2x"
        sizes="(max-width: 640px) 100vw, 320px"
      />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("div.portrait-placeholder")).toBeInTheDocument();
  });
});
