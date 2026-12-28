import { createContext, runInContext } from "node:vm";

import { register } from "tsx/esm/api";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const response = (status = 200) => ({
  ok: () => status >= 200 && status < 300,
  status: () => status,
});

const makePage = (overrides: Record<string, unknown> = {}) => {
  let closed = false;
  const page = {
    setDefaultTimeout: vi.fn(),
    setDefaultNavigationTimeout: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    route: vi.fn().mockImplementation((_pattern: string, handler: { (route: { continue: () => void }): void }) => {
      // Script-blocking pass-through: the mock never aborts; production blocks scripts here.
    }),
    goto: vi.fn().mockResolvedValue(response()),
    setContent: vi.fn().mockResolvedValue(undefined),
    addStyleTag: vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn().mockResolvedValue([]),
    emulateMedia: vi.fn().mockResolvedValue(undefined),
    pdf: vi.fn().mockResolvedValue(Buffer.from("%PDF")),
    close: vi.fn().mockImplementation(async () => { closed = true; }),
    isClosed: vi.fn().mockImplementation(() => closed),
    ...overrides,
  };
  return page;
};

const loadAdapter = async (options?: {
  readonly launch?: ReturnType<typeof vi.fn>;
  readonly pages?: ReturnType<typeof makePage>[];
}) => {
  const pages = options?.pages ?? [makePage()];
  const listeners = new Map<string, () => void>();
  const browser = {
    isConnected: vi.fn().mockReturnValue(true),
    on: vi.fn((event: string, callback: () => void) => { listeners.set(event, callback); }),
    newPage: vi.fn().mockImplementation(async () => pages.shift() ?? makePage()),
    version: vi.fn().mockReturnValue("Chromium test"),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const launch = options?.launch ?? vi.fn().mockResolvedValue(browser);
  vi.doMock("playwright", () => ({ chromium: { launch } }));
  const adapter = await import("../../src/services/browser-pdf.js");
  return { adapter, browser, launch, listeners };
};

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.doUnmock("playwright");
});

describe("browser PDF adapter", () => {
  it("returns structured per-call capture after print-media readiness", async () => {
    const page = makePage({
      evaluate: vi.fn()
        .mockResolvedValueOnce({ timeout: false, failed: [] })
        .mockResolvedValueOnce({ timeout: false, failed: [] })
        .mockResolvedValueOnce({
          missing: false,
          root: { x: 0, y: 0, width: 816, height: 1056 },
          regions: [{ id: "sheet", box: { x: 0, y: 0, width: 816, height: 1056 }, dom: { clientWidth: 816, clientHeight: 1056, scrollWidth: 816, scrollHeight: 1056 } }],
          problems: [],
        })
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce("<html><body>fixture</body></html>"),
    });
    const { adapter } = await loadAdapter({ pages: [page] });

    const result = await adapter.renderBrowserPdfWithReport(
      { html: "<article data-pdf-sheet data-template-region='sheet'></article>", singlePage: true },
      { mode: "layout", maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 100 },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pdf).toBeNull();
    expect(result.value.browserVersion).toBe("Chromium test");
    expect(result.value.printDomSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.value.observations.layout.status).toBe("observed");
    expect(result.value.observations.fit).toMatchObject({ status: "observed", value: { fits: true } });
    expect(page.emulateMedia).toHaveBeenCalledWith({ media: "print" });
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("returns captured asset failures without serializing PDF output", async () => {
    const page = makePage({
      evaluate: vi.fn()
        .mockResolvedValueOnce({ timeout: false, failed: ["https://img.test/broken.jpg"] })
        .mockResolvedValueOnce({ timeout: false, failed: [] })
        .mockResolvedValueOnce({
          missing: false,
          root: { x: 0, y: 0, width: 816, height: 1056 },
          regions: [],
          problems: [],
        })
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce("<html><body>fixture</body></html>"),
    });
    const { adapter } = await loadAdapter({ pages: [page] });

    const result = await adapter.renderBrowserPdfWithReport(
      { html: "<img src='broken.jpg'>" },
      { mode: "pdf", maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 100 },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pdf).toBeNull();
    expect(result.value.observations.resourceFailures).toMatchObject({ status: "observed", value: [{ kind: "request-failed" }] });
    expect(page.pdf).not.toHaveBeenCalled();
  });

  it("returns captured fit overflow without serializing PDF output", async () => {
    const page = makePage({
      evaluate: vi.fn()
        .mockResolvedValueOnce({ timeout: false, failed: [] })
        .mockResolvedValueOnce({ timeout: false, failed: [] })
        .mockResolvedValueOnce({
          missing: false,
          root: { x: 0, y: 0, width: 816, height: 1056 },
          regions: [],
          problems: [{ code: "vertical-overflow", regionId: null, message: "vertical content overflow" }],
        })
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce("<html><body>fixture</body></html>"),
    });
    const { adapter } = await loadAdapter({ pages: [page] });

    const result = await adapter.renderBrowserPdfWithReport(
      { html: "<article class='sheet'></article>", singlePage: true },
      { mode: "pdf", maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 100 },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pdf).toBeNull();
    expect(result.value.observations.fit).toMatchObject({ status: "observed", value: { fits: false } });
    expect(page.pdf).not.toHaveBeenCalled();
  });

  it("validates document preparation options before launching Chromium", async () => {
    const { adapter, launch } = await loadAdapter();

    await expect(adapter.renderBrowserPdf({})).rejects.toThrow("exactly one");
    await expect(adapter.renderBrowserPdf({ html: "<p>x</p>", url: "https://press.test" }))
      .rejects.toThrow("exactly one");
    await expect(adapter.renderBrowserPdf({ html: "<p>x</p>", replaceBodyHtml: "<p>y</p>" }))
      .rejects.toThrow("requires a url");
    await expect(adapter.renderBrowserPdf({
      url: "https://press.test",
      documentAttributes: { lang: "en" } as never,
    })).rejects.toThrow("data-* name");
    expect(launch).not.toHaveBeenCalled();
  });

  it("replaces only the URL-loaded body and applies data attributes before assets and print", async () => {
    const page = makePage();
    const { adapter } = await loadAdapter({ pages: [page] });

    await adapter.renderBrowserPdf({
      url: "https://press.test/creator",
      replaceBodyHtml: "<article data-pdf-sheet>One sheet</article>",
      documentAttributes: {
        "data-theme": "light",
        "data-export-voice": "records",
      },
      style: ".sheet { color: var(--color-text); }",
    });

    const [prepare, input] = page.evaluate.mock.calls[0] as [
      (value: {
        documentAttributes: Record<string, string>;
        replaceBodyHtml: string;
      }) => void,
      {
        documentAttributes: Record<string, string>;
        replaceBodyHtml: string;
      },
    ];
    const setAttribute = vi.fn();
    const body = { innerHTML: "original body" };
    vi.stubGlobal("document", { documentElement: { setAttribute }, body });
    prepare(input);
    vi.unstubAllGlobals();

    expect(setAttribute).toHaveBeenCalledWith("data-theme", "light");
    expect(setAttribute).toHaveBeenCalledWith("data-export-voice", "records");
    expect(body.innerHTML).toBe("<article data-pdf-sheet>One sheet</article>");
    expect(prepare.toString()).not.toContain("document.open");
    expect(page.goto.mock.invocationCallOrder[0]).toBeLessThan(page.evaluate.mock.invocationCallOrder[0]!);
    expect(page.evaluate.mock.invocationCallOrder[0]).toBeLessThan(page.addStyleTag.mock.invocationCallOrder[0]!);
    expect(page.addStyleTag.mock.invocationCallOrder[0]).toBeLessThan(page.evaluate.mock.invocationCallOrder[1]!);
    expect(page.evaluate.mock.invocationCallOrder[1]).toBeLessThan(page.emulateMedia.mock.invocationCallOrder[0]!);
  });

  it("reports readiness without querying or exposing Chromium version details", async () => {
    const { adapter, browser } = await loadAdapter();

    await expect(adapter.getBrowserPdfHealth()).resolves.toStrictEqual({ status: "ok" });
    expect(browser.version).not.toHaveBeenCalled();
  });

  it("reports an unavailable executable without retaining a failed singleton", async () => {
    const launch = vi.fn().mockRejectedValue(new Error("Executable doesn't exist"));
    const { adapter } = await loadAdapter({ launch });

    await expect(adapter.renderBrowserPdf({ html: "<p>test</p>" })).rejects.toThrow(
      "Executable doesn't exist",
    );
    await expect(adapter.getBrowserPdfHealth()).resolves.toStrictEqual({
      status: "unavailable",
    });
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it("enforces the hard end-to-end deadline and closes the active page", async () => {
    const page = makePage({ goto: vi.fn(() => new Promise(() => undefined)) });
    const { adapter } = await loadAdapter({ pages: [page] });

    await expect(adapter.renderBrowserPdf({
      url: "https://press.test/slow",
      timeoutMs: 15,
    })).rejects.toThrow("hard deadline");
    expect(page.close).toHaveBeenCalled();
  });

  it("rejects non-2xx live pages and cleans up the page", async () => {
    const page = makePage({ goto: vi.fn().mockResolvedValue(response(502)) });
    const { adapter } = await loadAdapter({ pages: [page] });

    await expect(adapter.renderBrowserPdf({ url: "https://press.test/fail" }))
      .rejects.toThrow("HTTP 502");
    expect(page.pdf).not.toHaveBeenCalled();
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("rejects failed image/font readiness instead of printing missing assets", async () => {
    const page = makePage({ evaluate: vi.fn().mockResolvedValue(["https://img.test/broken.jpg"]) });
    const { adapter } = await loadAdapter({ pages: [page] });

    await expect(adapter.renderBrowserPdf({ html: "<img src='broken.jpg'>" }))
      .rejects.toThrow("assets failed to load");
    expect(page.pdf).not.toHaveBeenCalled();
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("rejects a one-sheet whose DOM geometry overflows the Letter root", async () => {
    const page = makePage({
      evaluate: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce({
          missing: false,
          root: { x: 0, y: 0, width: 816, height: 1056 },
          regions: [],
          problems: [{ code: "vertical-overflow", regionId: null, message: "vertical content overflow" }],
        }),
    });
    const { adapter } = await loadAdapter({ pages: [page] });

    await expect(adapter.renderBrowserPdf({ html: "<article class='sheet'></article>", singlePage: true }))
      .rejects.toThrow("does not fit one page");
    expect(page.pdf).not.toHaveBeenCalled();
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("cleans up pages when PDF generation throws", async () => {
    const page = makePage({ pdf: vi.fn().mockRejectedValue(new Error("print failed")) });
    const { adapter } = await loadAdapter({ pages: [page] });

    await expect(adapter.renderBrowserPdf({ html: "<p>test</p>" })).rejects.toThrow("print failed");
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("allows at most two Chromium pages concurrently", async () => {
    const pdfResolvers: Array<(value: Buffer) => void> = [];
    const pages = Array.from({ length: 3 }, () => makePage({
      pdf: vi.fn(() => new Promise<Buffer>((resolve) => pdfResolvers.push(resolve))),
    }));
    const { adapter, browser } = await loadAdapter({ pages: [...pages] });

    const renders = [1, 2, 3].map((id) => adapter.renderBrowserPdf({ html: `<p>${id}</p>` }));
    await vi.waitFor(() => expect(browser.newPage).toHaveBeenCalledTimes(2));
    expect(pdfResolvers).toHaveLength(2);

    pdfResolvers[0]!(Buffer.from("%PDF first"));
    await vi.waitFor(() => expect(browser.newPage).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(pdfResolvers).toHaveLength(3));
    pdfResolvers[1]!(Buffer.from("%PDF second"));
    pdfResolvers[2]!(Buffer.from("%PDF third"));

    await expect(Promise.all(renders)).resolves.toHaveLength(3);
    expect(Math.max(...pages.map((page) => page.close.mock.invocationCallOrder[0] ?? 0))).toBeGreaterThan(0);
  });
});

// ── Page realm ──
// The API process runs through tsx, whose esbuild transform (keepNames) wraps named
// functions in `__name(...)` calls and defines that helper once in module scope.
// Playwright compiles the serialized source of a page.evaluate callback inside the
// page, where no module binding exists. The helpers below load the adapter through
// tsx and run its callbacks in such a realm, which the mocked page above never does.

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

type Adapter = typeof import("../../src/services/browser-pdf.js");

interface PageElementOptions {
  readonly attributes?: Readonly<Record<string, string>>;
  readonly box?: Box;
  /** Content extent when it differs from the box; larger than the box is overflow. */
  readonly scroll?: { readonly width: number; readonly height: number };
  /** Decoded pixels of an `<img>`. Every image is loaded; 0 × 0 is a failed image. */
  readonly pixels?: { readonly width: number; readonly height: number };
  readonly children?: readonly PageElement[];
}

interface PageDocument {
  readonly documentElement: PageElement;
  readonly fonts: { readonly ready: Promise<unknown> };
  readonly images: readonly PageElement[];
  querySelector(selector: string): PageElement | null;
  querySelectorAll(selector: string): readonly PageElement[];
}

const COMPOUND_SELECTOR = /^(\*|[a-z][\w-]*)?((?:\.[\w-]+|\[[\w-]+\])*)$/i;
const CLASS_OR_ATTRIBUTE = /\.[\w-]+|\[[\w-]+\]/g;

const matchesCompound = (element: PageElement, compound: string): boolean => {
  const parts = COMPOUND_SELECTOR.exec(compound);
  if (!parts) throw new Error(`Unsupported page selector: ${compound}`);
  const [, tag, features] = parts;
  if (tag && tag !== "*" && element.tagName !== tag.toUpperCase()) return false;
  return (features?.match(CLASS_OR_ATTRIBUTE) ?? []).every((feature) => feature.startsWith(".")
    ? element.className.split(/\s+/).includes(feature.slice(1))
    : element.attributes.has(feature.slice(1, -1)));
};

/** Tag, class, attribute and universal selectors, with comma and descendant combinators. */
const matchesSelector = (element: PageElement, selector: string): boolean => selector.split(",").some((candidate) => {
  const compounds = candidate.trim().split(/\s+/);
  const leaf = compounds[compounds.length - 1];
  if (!leaf || !matchesCompound(element, leaf)) return false;
  let ancestor = element.parentElement;
  // Each earlier compound matches an ancestor, nearest first.
  for (let index = compounds.length - 2; index >= 0; index -= 1) {
    const compound = compounds[index];
    if (!compound) return false;
    while (ancestor && !matchesCompound(ancestor, compound)) ancestor = ancestor.parentElement;
    if (!ancestor) return false;
    ancestor = ancestor.parentElement;
  }
  return true;
});

function* descendantElements(element: PageElement): Generator<PageElement> {
  for (const child of element.children) {
    yield child;
    yield* descendantElements(child);
  }
}

class PageElement {
  readonly tagName: string;
  readonly attributes: Map<string, string>;
  readonly box: Box;
  readonly extent: { readonly width: number; readonly height: number };
  readonly pixels: { readonly width: number; readonly height: number } | null;
  readonly children: readonly PageElement[];
  parentElement: PageElement | null = null;
  readonly dataset: Record<string, string | undefined>;

  constructor(tagName: string, options: PageElementOptions = {}) {
    const box = options.box ?? { x: 0, y: 0, width: 0, height: 0 };
    this.tagName = tagName.toUpperCase();
    this.attributes = new Map(Object.entries(options.attributes ?? {}));
    this.box = box;
    this.extent = options.scroll ?? { width: box.width, height: box.height };
    this.pixels = this.tagName === "IMG" ? options.pixels ?? { width: 0, height: 0 } : null;
    this.children = options.children ?? [];
    for (const child of this.children) child.parentElement = this;
    this.dataset = new Proxy({}, {
      get: (_, key) => (typeof key === "string"
        ? this.attributes.get(`data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`)
        : undefined),
    });
  }

  get className(): string { return this.attributes.get("class") ?? ""; }
  get clientWidth(): number { return this.box.width; }
  get clientHeight(): number { return this.box.height; }
  get scrollWidth(): number { return this.extent.width; }
  get scrollHeight(): number { return this.extent.height; }
  get complete(): boolean { return true; }
  get naturalWidth(): number { return this.pixels?.width ?? 0; }
  get naturalHeight(): number { return this.pixels?.height ?? 0; }
  get outerHTML(): string {
    const tag = this.tagName.toLowerCase();
    return `<${tag}>page</${tag}>`;
  }

  getBoundingClientRect(): Box { return this.box; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  matches(selector: string): boolean { return matchesSelector(this, selector); }
  querySelectorAll(selector: string): PageElement[] {
    return [...descendantElements(this)].filter((element) => matchesSelector(element, selector));
  }
  querySelector(selector: string): PageElement | null { return this.querySelectorAll(selector)[0] ?? null; }
}

const makePageElement = (tagName: string, options: PageElementOptions = {}): PageElement => new PageElement(tagName, options);

const makePageDocument = (root: PageElement): PageDocument => {
  const matching = (selector: string): PageElement[] =>
    [root, ...descendantElements(root)].filter((element) => matchesSelector(element, selector));
  return {
    documentElement: root,
    fonts: { ready: Promise.resolve() },
    get images(): readonly PageElement[] { return matching("img"); },
    querySelector: (selector) => matching(selector)[0] ?? null,
    querySelectorAll: matching,
  };
};

const PAGE_PDF = Buffer.from("%PDF page realm");

const makePageRealmPage = (document: PageDocument) => {
  // Only what a page exposes: no Node, module or bundler bindings.
  const realm = createContext({
    document,
    window: {
      setTimeout: (handler: () => void, ms: number) => {
        const timer = setTimeout(handler, ms);
        timer.unref();
        return timer;
      },
    },
    getComputedStyle: () => ({ backgroundImage: "none", display: "block", paddingBottom: "0px", position: "static", visibility: "visible" }),
    Node: { TEXT_NODE: 3 },
  });
  const pdf = vi.fn().mockResolvedValue(PAGE_PDF);
  const close = vi.fn().mockResolvedValue(undefined);
  const page = {
    setDefaultTimeout: vi.fn(),
    setDefaultNavigationTimeout: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    route: vi.fn(),
    goto: vi.fn().mockResolvedValue(response()),
    setContent: vi.fn().mockResolvedValue(undefined),
    addStyleTag: vi.fn().mockResolvedValue(undefined),
    emulateMedia: vi.fn().mockResolvedValue(undefined),
    pdf,
    close,
    isClosed: vi.fn().mockReturnValue(false),
    evaluate: async (callback: (arg?: unknown) => unknown, arg?: unknown): Promise<unknown> => {
      const inPage = runInContext(`(${String(callback)})`, realm) as (arg?: unknown) => unknown;
      try {
        // Playwright returns a page-side result by value and reports page errors as its own.
        return structuredClone(await inPage(arg));
      } catch (error) {
        throw new Error(`page.evaluate: ${String(error)}`);
      }
    },
  };
  return { page, pdf, close, document };
};

const makePageRealmBrowser = (page: ReturnType<typeof makePageRealmPage>["page"]) => ({
  isConnected: vi.fn().mockReturnValue(true),
  on: vi.fn(),
  newPage: vi.fn().mockResolvedValue(page),
  version: vi.fn().mockReturnValue("Chromium page realm"),
  close: vi.fn().mockResolvedValue(undefined),
});

const SHEET_BOX: Box = { x: 0, y: 0, width: 816, height: 1056 };
const LEAD_BOX: Box = { x: 24, y: 80, width: 360, height: 480 };
const HERO_BOX: Box = { x: 400, y: 80, width: 392, height: 220 };
const FALLBACK_BOX: Box = { x: 24, y: 560, width: 360, height: 480 };
const LIVE_BOX: Box = { x: 400, y: 320, width: 64, height: 64 };

/** One sheet with a marked figure, a marked image, a marked slot without an image and an unmarked image. */
const makeOneSheetPage = (options: { readonly overflowing?: boolean } = {}): PageDocument => makePageDocument(makePageElement("html", {
  children: [makePageElement("body", {
    children: [makePageElement("article", {
      attributes: { "data-pdf-sheet": "", "data-template-region": "sheet" },
      box: SHEET_BOX,
      ...(options.overflowing ? { scroll: { width: 816, height: 1200 } } : {}),
      children: [
        makePageElement("h1", { attributes: { "data-template-region": "title" }, box: { x: 0, y: 24, width: 816, height: 48 } }),
        makePageElement("figure", {
          attributes: { "data-template-image": "lead" },
          box: LEAD_BOX,
          children: [makePageElement("img", { pixels: { width: 1200, height: 1600 } })],
        }),
        makePageElement("img", {
          attributes: { "data-template-image": "hero" },
          box: HERO_BOX,
          pixels: { width: 1600, height: 900 },
        }),
        makePageElement("div", { attributes: { "data-template-image": "fallback" }, box: FALLBACK_BOX }),
        makePageElement("img", { box: LIVE_BOX, pixels: { width: 64, height: 64 } }),
      ],
    })],
  })],
}));

/** Load the adapter through tsx, the transform the API process runs under (`node --import tsx`). */
const loadAdapterUnderTsx = async (): Promise<{
  readonly chromium: typeof import("playwright")["chromium"];
  readonly adapter: Adapter;
}> => {
  const scope = register({ namespace: "browser-pdf-page-realm" });
  try {
    const [playwright, adapter] = await Promise.all([
      scope.import("playwright", import.meta.url),
      scope.import("../../src/services/browser-pdf.ts", import.meta.url),
    ]);
    return {
      chromium: (playwright as typeof import("playwright")).chromium,
      adapter: adapter as Adapter,
    };
  } finally {
    await scope.unregister();
  }
};

const imageObservation = (
  ref: string,
  outcome: "ready" | "fallback",
  naturalPixels: { readonly width: number; readonly height: number } | null,
  domBox: Box,
  reason: string | null = null,
) => ({ ref, inputPointer: null, assetId: null, outcome, reason, targetPixels: null, naturalPixels, domBox });

describe("browser PDF adapter callbacks in the page realm", () => {
  let chromium: typeof import("playwright")["chromium"];
  let adapter: Adapter;

  beforeAll(async () => {
    ({ chromium, adapter } = await loadAdapterUnderTsx());
  });

  afterEach(async () => {
    await adapter?.closeBrowserPdf();
  });

  const openPage = (document: PageDocument): ReturnType<typeof makePageRealmPage> => {
    const realm = makePageRealmPage(document);
    vi.spyOn(chromium, "launch").mockResolvedValue(makePageRealmBrowser(realm.page) as never);
    return realm;
  };

  it("measures images and fit through callbacks serialized into the page realm", async () => {
    const { page, pdf, document } = openPage(makeOneSheetPage());

    const result = await adapter.renderBrowserPdfWithReport(
      { url: "https://press.test/creator", documentAttributes: { "data-export-voice": "records" }, singlePage: true },
      { mode: "pdf", maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 100 },
    );

    if (!result.ok) throw new Error(result.error.error.message);
    expect(result.value.observations.fit).toEqual({ status: "observed", value: { fits: true, issues: [] } });
    // Marked elements report their own box; marked images are not reported again as live images.
    expect(result.value.observations.images).toEqual({
      status: "observed",
      value: [
        imageObservation("lead", "ready", { width: 1200, height: 1600 }, LEAD_BOX),
        imageObservation("hero", "ready", { width: 1600, height: 900 }, HERO_BOX),
        imageObservation("fallback", "fallback", null, FALLBACK_BOX, "template fallback is rendered"),
        imageObservation("live-image:0", "ready", { width: 64, height: 64 }, LIVE_BOX),
      ],
    });
    // Measurement completed, so the capture went on to serialize the PDF.
    expect(Buffer.from(result.value.pdf ?? new Uint8Array(0)).toString()).toBe(PAGE_PDF.toString());
    expect(pdf).toHaveBeenCalledOnce();
    expect(document.documentElement.attributes.get("data-export-voice")).toBe("records");
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("refuses an overflowing one-sheet measured through callbacks serialized into the page realm", async () => {
    const { page } = openPage(makeOneSheetPage({ overflowing: true }));

    await expect(adapter.renderBrowserPdf({
      url: "https://press.test/epk",
      singlePage: true,
      refineCreditWraps: true,
    })).rejects.toThrow("Press one-sheet does not fit one page: vertical content overflow");
    expect(page.pdf).not.toHaveBeenCalled();
    expect(page.close).toHaveBeenCalledOnce();
  });
});
