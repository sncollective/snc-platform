import { createHmac } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const { TEST_KEY, TEST_SALT, imgproxyConfig } = vi.hoisted(() => {
  const key = "11".repeat(32);
  const salt = "22".repeat(32);

  return {
    TEST_KEY: key,
    TEST_SALT: salt,
    imgproxyConfig: {
      IMGPROXY_URL: "https://images.example.test",
      IMGPROXY_KEY: key as string | undefined,
      IMGPROXY_SALT: salt as string | undefined,
      S3_BUCKET: "snc-media",
    },
  };
});

vi.mock("../../src/config.js", () => ({ config: imgproxyConfig }));

// The stub keeps pino from being built when imgproxy.ts loads its root logger.
vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: { warn: vi.fn() },
}));

import {
  buildDprSrcSet,
  buildImgproxyUrl,
  buildPressImageUrl,
  buildSrcSet,
  THUMBNAIL_WIDTHS,
} from "../../src/lib/imgproxy.js";

beforeEach(() => {
  imgproxyConfig.IMGPROXY_KEY = TEST_KEY;
  imgproxyConfig.IMGPROXY_SALT = TEST_SALT;
});

const IMAGE = {
  key: "library/sha256/example.jpg",
  alt: "The band on stage",
};

const splitSignedUrl = (url: string): { signature: string; path: string } => {
  const remainder = url.slice("https://images.example.test/".length);
  const pathStart = remainder.indexOf("/");
  return {
    signature: remainder.slice(0, pathStart),
    path: remainder.slice(pathStart),
  };
};

const expectedSignature = (path: string): string => {
  const hmac = createHmac("sha256", Buffer.from(TEST_KEY, "hex"));
  hmac.update(Buffer.from(TEST_SALT, "hex"));
  hmac.update(path);
  return hmac.digest("base64url");
};

const signatureOf = (url: string): string => splitSignedUrl(url).signature;

describe("buildPressImageUrl", () => {
  it("builds and signs the complete no-crop banner path at the requested width", () => {
    const result = buildPressImageUrl(IMAGE, "banner", 1500);
    const { signature, path } = splitSignedUrl(result.src);

    expect(path).toBe(
      "/rs:fill:1500:500:0/q:95/g:ce/plain/s3://snc-media/library/sha256/example.jpg",
    );
    expect(signature).toBe(expectedSignature(path));
  });

  it("converts a normalized crop rectangle to dimensions and focal-point center", () => {
    const result = buildPressImageUrl(
      { ...IMAGE, crop: { x: 0.1, y: 0.2, width: 0.6, height: 0.4 } },
      "banner",
      1500,
    );

    expect(splitSignedUrl(result.src).path).toContain(
      "/c:0.6:0.4:fp:0.4:0.4/rs:fill:1500:500:0/q:95/g:ce/",
    );
  });

  it("encodes normalized full-source crop axes with imgproxy's zero sentinel", () => {
    const bothAxes = buildPressImageUrl(
      { ...IMAGE, crop: { x: 0, y: 0, width: 1, height: 1 } },
      "member",
      600,
    );
    const widthAxis = buildPressImageUrl(
      { ...IMAGE, crop: { x: 0, y: 0.25, width: 1, height: 0.5 } },
      "member",
      600,
    );

    expect(splitSignedUrl(bothAxes.src).path).toContain("/c:0:0:fp:0.5:0.5/");
    expect(splitSignedUrl(widthAxis.src).path).toContain("/c:0:0.5:fp:0.5:0.5/");
  });

  it("canonicalizes crop segments to six decimals with trailing zeros removed", () => {
    const result = buildPressImageUrl(
      {
        ...IMAGE,
        crop: {
          x: 0.12345649,
          y: 0.20000001,
          width: 0.6000001,
          height: 0.33333349,
        },
      },
      "gallery",
      960,
    );

    expect(splitSignedUrl(result.src).path).toContain(
      "/c:0.6:0.333333:fp:0.423457:0.366667/rs:fill:960:720:0/q:95/g:ce/",
    );
  });

  it.each([
    ["banner", 1200, 400, "100vw"],
    ["about", 1200, 1500, "(max-width: 760px) 100vw, 360px"],
    ["member", 1200, 1200, "(max-width: 760px) 50vw, 240px"],
    [
      "gallery",
      1200,
      900,
      "(max-width: 480px) 84vw, (max-width: 760px) 45vw, 300px",
    ],
    ["cover", 1200, 1200, "(max-width: 480px) 92px, 145px"],
  ] as const)("uses the pinned %s ratio and sizes", (slot, width, height, sizes) => {
    const result = buildPressImageUrl(IMAGE, slot, width);

    expect(splitSignedUrl(result.src).path).toContain(
      `/rs:fill:${width}:${height}:0/q:95/g:ce/`,
    );
    expect(result.sizes).toBe(sizes);
  });

  it("builds de-duplicated quarter, half, and full candidates with one exact crop", () => {
    const crop = { x: 0.1, y: 0.2, width: 0.6, height: 0.4 };
    const result = buildPressImageUrl({ ...IMAGE, crop }, "banner", 1500);
    const candidates = result.srcSet.split(", ");

    expect(candidates.map((candidate) => candidate.slice(candidate.lastIndexOf(" ") + 1)))
      .toEqual(["375w", "750w", "1500w"]);
    expect(candidates.map((candidate) => splitSignedUrl(candidate.slice(0, candidate.lastIndexOf(" "))).path))
      .toEqual([
        "/c:0.6:0.4:fp:0.4:0.4/rs:fill:375:125:0/q:95/g:ce/plain/s3://snc-media/library/sha256/example.jpg",
        "/c:0.6:0.4:fp:0.4:0.4/rs:fill:750:250:0/q:95/g:ce/plain/s3://snc-media/library/sha256/example.jpg",
        "/c:0.6:0.4:fp:0.4:0.4/rs:fill:1500:500:0/q:95/g:ce/plain/s3://snc-media/library/sha256/example.jpg",
      ]);

    const narrow = buildPressImageUrl(IMAGE, "member", 320);
    expect(narrow.srcSet.match(/ \d+w/g)).toEqual([" 160w", " 320w"]);
  });

  it("changes the signature with crop, slot ratio, or width and stays deterministic", () => {
    const baseline = buildPressImageUrl(IMAGE, "banner", 1500);
    const unchanged = buildPressImageUrl(IMAGE, "banner", 1500);
    const cropped = buildPressImageUrl(
      { ...IMAGE, crop: { x: 0.1, y: 0.2, width: 0.6, height: 0.4 } },
      "banner",
      1500,
    );
    const differentSlot = buildPressImageUrl(IMAGE, "about", 1500);
    const differentWidth = buildPressImageUrl(IMAGE, "banner", 1200);

    expect(unchanged).toEqual(baseline);
    expect(signatureOf(cropped.src)).not.toBe(signatureOf(baseline.src));
    expect(signatureOf(differentSlot.src)).not.toBe(signatureOf(baseline.src));
    expect(signatureOf(differentWidth.src)).not.toBe(signatureOf(baseline.src));
  });

  it.each([0, -1, 100.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid output width %s",
    (width) => {
      expect(() => buildPressImageUrl(IMAGE, "banner", width)).toThrow(RangeError);
    },
  );
});

describe("responsive imgproxy builders", () => {
  it("uses the unsafe prefix when signing values are absent", () => {
    imgproxyConfig.IMGPROXY_KEY = undefined;
    imgproxyConfig.IMGPROXY_SALT = undefined;

    expect(buildImgproxyUrl("content/example.jpg", 640)).toBe(
      "https://images.example.test/unsafe/rs:fill:640:0/g:ce/plain/s3://snc-media/content/example.jpg",
    );
  });

  it("signs the complete width-only path when signing values are present", () => {
    const url = buildImgproxyUrl("content/example.jpg", 640);
    const { signature, path } = splitSignedUrl(url);

    expect(path).toBe("/rs:fill:640:0/g:ce/plain/s3://snc-media/content/example.jpg");
    expect(signature).toBe(expectedSignature(path));
    expect(signature).not.toBe("unsafe");
  });

  it("applies custom resize type and gravity options", () => {
    const url = buildImgproxyUrl("content/example.jpg", 640, {
      resizeType: "fit",
      gravity: "no",
    });

    expect(splitSignedUrl(url).path).toBe(
      "/rs:fit:640:0/g:no/plain/s3://snc-media/content/example.jpg",
    );
  });

  it("includes quality when specified", () => {
    const url = buildImgproxyUrl("content/example.jpg", 640, { quality: 82 });

    expect(splitSignedUrl(url).path).toContain("/rs:fill:640:0/g:ce/q:82/");
  });

  it("builds one width-descriptor srcSet entry per thumbnail width", () => {
    const candidates = buildSrcSet("content/example.jpg", THUMBNAIL_WIDTHS).split(", ");

    expect(candidates).toHaveLength(4);
    expect(candidates.map((candidate) => candidate.slice(candidate.lastIndexOf(" ") + 1)))
      .toEqual(THUMBNAIL_WIDTHS.map((width) => `${width}w`));
    expect(candidates.map((candidate) => splitSignedUrl(candidate.slice(0, candidate.lastIndexOf(" "))).path))
      .toEqual(THUMBNAIL_WIDTHS.map((width) =>
        `/rs:fill:${width}:0/g:ce/plain/s3://snc-media/content/example.jpg`
      ));
  });

  it("builds 1x, 2x, and 3x DPR entries with logical width and height", () => {
    const candidates = buildDprSrcSet("avatars/example.jpg", 96, 96).split(", ");

    expect(candidates).toHaveLength(3);
    expect(candidates.map((candidate) => candidate.slice(candidate.lastIndexOf(" ") + 1)))
      .toEqual(["1x", "2x", "3x"]);
    expect(candidates.map((candidate) => splitSignedUrl(candidate.slice(0, candidate.lastIndexOf(" "))).path))
      .toEqual([1, 2, 3].map((dpr) =>
        `/rs:fill:96:96/g:ce/dpr:${dpr}/plain/s3://snc-media/avatars/example.jpg`
      ));
  });
});
