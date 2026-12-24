#!/usr/bin/env node

import { createRequire } from "node:module";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const outputDir = resolve(projectRoot, "apps/web/public/og");
const requireE2e = createRequire(resolve(projectRoot, "apps/e2e/package.json"));
const requireWeb = createRequire(resolve(projectRoot, "apps/web/package.json"));
const { chromium } = requireE2e("@playwright/test");

const [mark, displayFont, bodyFont] = await Promise.all([
  readFile(resolve(projectRoot, "apps/web/public/logo-mark.svg"), "utf8"),
  readFile(requireWeb.resolve("@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2")),
  readFile(requireWeb.resolve("@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2")),
]);

const variants = [
  {
    file: "default.png",
    name: "Signal to Noise Collective",
    subtitle: "A platform cooperative offering media services to creators and connecting artists to fans.",
    domain: "s-nc.org",
    accent: "#F5A623",
  },
  {
    file: "studio.png",
    name: "S/NC Studio",
    subtitle: "Recording, mixing, mastering, audio & video production, and live field recording.",
    domain: "s-nc.org/studio",
    accent: "#D88F5E",
  },
  {
    file: "live.png",
    name: "S/NC TV",
    subtitle: "Live broadcasts, sessions, and community programming from independent creators.",
    domain: "s-nc.org/live",
    accent: "#4FE0D8",
  },
  {
    file: "press.png",
    name: "S/NC Records",
    subtitle: "Artist press kits, releases, and community pages from Signal to Noise Collective.",
    domain: "s-nc.org",
    accent: "#FF6B5E",
  },
  // The minimal launch surface's share card. It states what S/NC does and nothing about its
  // legal structure: the incorporation is not filed yet, so no card may claim it.
  {
    file: "launch.png",
    name: "Signal to Noise Collective",
    subtitle: "Recording, production, and artist support services",
    domain: "s-nc.org",
    accent: "#F5A623",
  },
];

// `node scripts/generate-og.mjs launch press` regenerates only those cards (by file stem).
const requested = new Set(process.argv.slice(2));
const selected = requested.size === 0 ? variants : variants.filter((v) => requested.has(v.file.replace(/\.png$/, "")));

const dataUrl = (buffer) => `data:font/woff2;base64,${buffer.toString("base64")}`;
const html = ({ name, subtitle, domain, accent }) => `<!doctype html>
<html>
<head>
  <style>
    @font-face { font-family: Fraunces; src: url("${dataUrl(displayFont)}"); font-weight: 100 900; }
    @font-face { font-family: "Source Sans 3"; src: url("${dataUrl(bodyFont)}"); font-weight: 200 900; }
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
    body { background: #171929; }
    .card {
      display: grid;
      grid-template-columns: 338px 1fr;
      width: 1200px;
      height: 630px;
      overflow: hidden;
      background: #171929;
      color: #EFE9D8;
    }
    .spine {
      position: relative;
      display: grid;
      place-items: center;
      border-right: 1px solid rgba(239, 233, 216, .16);
      background: color-mix(in srgb, ${accent} 8%, #171929);
    }
    .spine::before {
      position: absolute;
      inset: 0 auto 0 0;
      width: 16px;
      background: ${accent};
      content: "";
    }
    .mark { width: 224px; height: 224px; padding: 12px; color: #EFE9D8; }
    .mark svg { width: 100%; height: 100%; fill: currentColor; }
    .content {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: flex-start;
      padding: 64px 80px;
      gap: 28px;
    }
    h1 {
      margin: 0;
      color: #EFE9D8;
      font: 650 76px/1.05 Fraunces, Georgia, serif;
      letter-spacing: -.035em;
      text-wrap: balance;
    }
    .rule {
      width: 104px;
      height: 6px;
      border-radius: 3px;
      background: ${accent};
    }
    .subtitle {
      margin: 0;
      color: rgba(239, 233, 216, .82);
      font: 400 30px/1.45 "Source Sans 3", system-ui, sans-serif;
      max-width: 660px;
    }
    .domain {
      margin: 12px 0 0;
      color: ${accent};
      font: 600 22px/1 "Source Sans 3", system-ui, sans-serif;
      letter-spacing: .04em;
    }
  </style>
</head>
<body>
  <main class="card">
    <aside class="spine"><div class="mark">${mark}</div></aside>
    <section class="content">
      <h1>${name}</h1>
      <div class="rule"></div>
      <p class="subtitle">${subtitle}</p>
      <p class="domain">${domain}</p>
    </section>
  </main>
</body>
</html>`;

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const variant of selected) {
    await page.setContent(html(variant), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".card").screenshot({ path: resolve(outputDir, variant.file) });
    console.log(`generated apps/web/public/og/${variant.file}`);
  }
} finally {
  await browser.close();
}
