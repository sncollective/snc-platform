import { createHash } from "node:crypto";

import type { Browser, Page, Request, Response } from "playwright";
import { chromium } from "playwright";

import { rootLogger } from "../logging/logger.js";
import type {
  TemplateFit,
  TemplateImageObservation,
  TemplateLayoutGeometry,
  TemplateRenderReport,
  TemplateResourceFailure,
  TemplateRect,
} from "@snc/shared";
import { err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { TemplateArtifactError } from "./template-artifact-error.js";

const LETTER_WIDTH_IN = 8.5;
const LETTER_HEIGHT_IN = 11;
const DEFAULT_RENDER_TIMEOUT_MS = 30_000;
const ASSET_WAIT_CAP_MS = 8_000;
const MAX_CONCURRENT_PAGES = 2;

type ReleaseSlot = () => void;
type SlotWaiter = {
  readonly resolve: (release: ReleaseSlot) => void;
  readonly reject: (error: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
};

let browserPromise: Promise<Browser> | null = null;
let activePages = 0;
const slotWaiters: SlotWaiter[] = [];

export interface BrowserPdfOptions {
  readonly html?: string;
  readonly url?: string;
  readonly replaceBodyHtml?: string;
  readonly documentAttributes?: Readonly<Record<`data-${string}`, string>>;
  readonly style?: string;
  readonly singlePage?: boolean;
  /** Suppress a multi-part credit row's trailing separator dot when the row wraps at it. */
  readonly refineCreditWraps?: boolean;
  /** Page geometry for the emitted PDF; defaults to US Letter. */
  readonly pageSize?: {
    readonly widthIn: number;
    readonly heightIn: number;
  };
  readonly timeoutMs?: number;
}

export interface BrowserPdfHealth {
  readonly status: "ok" | "unavailable";
  readonly browserVersion?: string;
  readonly activePages: number;
  readonly queuedPages: number;
  readonly error?: string;
}

export class BrowserPdfTimeoutError extends Error {
  constructor() {
    super("Press PDF rendering exceeded its hard deadline");
    this.name = "BrowserPdfTimeoutError";
  }
}

export class BrowserPdfPreflightError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrowserPdfPreflightError";
  }
}

/** Single-page fit failure — retryable at a denser tier, unlike other preflight failures. */
export class BrowserPdfSinglePageFitError extends BrowserPdfPreflightError {
  constructor(message: string) {
    super(message);
    this.name = "BrowserPdfSinglePageFitError";
  }
}

/** Per-call evidence returned by the source-bound reporting adapter. */
export interface BrowserPdfCapture {
  readonly pdf: Uint8Array | null;
  readonly browserVersion: string | null;
  readonly printDomSha256: string | null;
  readonly requestedPage: { readonly widthIn: number; readonly heightIn: number };
  readonly observations: Pick<TemplateRenderReport["observations"], "layout" | "fit" | "images" | "resourceFailures" | "pdf">;
}

/** A browser failure retains only evidence captured during that invocation. */
export interface BrowserPdfCaptureFailure {
  readonly error: TemplateArtifactError;
  readonly capture: BrowserPdfCapture | null;
}

class BrowserReportFailure extends Error {
  readonly capture: BrowserPdfCapture;
  readonly causeError: unknown;

  constructor(cause: unknown, capture: BrowserPdfCapture) {
    super("Browser reporting capture failed");
    this.name = "BrowserReportFailure";
    this.causeError = cause;
    this.capture = capture;
  }
}

const REPORT_DOM_LIMIT_BYTES = 64 * 1024 * 1024;
const requestedPageFor = (options: BrowserPdfOptions): { readonly widthIn: number; readonly heightIn: number } => ({
  widthIn: options.pageSize?.widthIn ?? LETTER_WIDTH_IN,
  heightIn: options.pageSize?.heightIn ?? LETTER_HEIGHT_IN,
});

const safeResourceRef = (raw: string): string => {
  if (!raw.includes("://") && !raw.startsWith("data:") && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,2047}$/.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "data:") return "data:";
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      // Keep only a neutral origin-based identifier. Query strings and path
      // components can both carry signed URLs or opaque storage credentials.
      return `${parsed.origin}/resource`;
    }
    return `${parsed.protocol}//resource`;
  } catch {
    return /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,2047}$/.test(raw) ? raw : "resource";
  }
};

const safeResourceMessage = (raw: string): string => raw.slice(0, 2048);

const reportRect = (value: unknown): TemplateRect | null => {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (![candidate.x, candidate.y, candidate.width, candidate.height].every((part) => typeof part === "number" && Number.isFinite(part))) return null;
  if ((candidate.width as number) < 0 || (candidate.height as number) < 0) return null;
  return {
    x: candidate.x as number,
    y: candidate.y as number,
    width: candidate.width as number,
    height: candidate.height as number,
  };
};

const reportLayout = (raw: unknown): TemplateLayoutGeometry | null => {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as { root?: unknown; regions?: unknown };
  const root = reportRect(candidate.root);
  if (!root || !Array.isArray(candidate.regions)) return null;
  const regions: TemplateLayoutGeometry["regions"] = [];
  const ids = new Set<string>();
  for (const region of candidate.regions) {
    if (typeof region !== "object" || region === null) return null;
    const entry = region as Record<string, unknown>;
    if (typeof entry.id !== "string" || ids.has(entry.id) || !reportRect(entry.box)) return null;
    ids.add(entry.id);
    const dom = entry.dom;
    if (dom !== null && (typeof dom !== "object" || dom === null)) return null;
    if (dom !== null) {
      const metrics = dom as Record<string, unknown>;
      if (![metrics.clientWidth, metrics.clientHeight, metrics.scrollWidth, metrics.scrollHeight].every((part) => typeof part === "number" && Number.isFinite(part) && part >= 0)) return null;
    }
    regions.push({
      id: entry.id,
      box: reportRect(entry.box) as TemplateRect,
      dom: dom as TemplateLayoutGeometry["regions"][number]["dom"],
    });
  }
  return { unit: "css-px", root, regions };
};

const reportImage = (raw: unknown): TemplateImageObservation | null => {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.ref !== "string" || !reportRect(value.domBox)) return null;
  const natural = value.naturalPixels;
  const outcome = value.outcome === "ready"
    || value.outcome === "failed"
    || value.outcome === "fallback"
    || value.outcome === "omitted"
    ? value.outcome
    : null;
  if (!outcome) return null;
  return {
    ref: safeResourceRef(value.ref),
    inputPointer: null,
    assetId: null,
    outcome,
    reason: typeof value.reason === "string" ? value.reason : null,
    targetPixels: null,
    naturalPixels: typeof natural === "object" && natural !== null
      && typeof (natural as Record<string, unknown>).width === "number"
      && typeof (natural as Record<string, unknown>).height === "number"
      && Number.isSafeInteger((natural as Record<string, unknown>).width)
      && Number.isSafeInteger((natural as Record<string, unknown>).height)
      && (natural as Record<string, number>).width! >= 0
      && (natural as Record<string, number>).height! >= 0
      ? {
        width: (natural as Record<string, number>).width!,
        height: (natural as Record<string, number>).height!,
      }
      : null,
    domBox: reportRect(value.domBox),
  };
};

const captureError = (error: unknown): TemplateArtifactError => {
  if (error instanceof TemplateArtifactError) return error;
  if (error instanceof BrowserPdfTimeoutError) return new TemplateArtifactError("RENDER_TIMEOUT", error.message, null);
  if (error instanceof BrowserPdfSinglePageFitError) return new TemplateArtifactError("FIT_REJECTED", error.message, null);
  if (error instanceof BrowserPdfPreflightError) {
    if (error.message.includes("DOM exceeds") || error.message.includes("output exceeds")) return new TemplateArtifactError("LIMIT_EXCEEDED", error.message, null);
    return new TemplateArtifactError("ASSET_FAILED", error.message, null);
  }
  return new TemplateArtifactError("RENDER_FAILED", error instanceof Error ? error.message : "Browser rendering failed", null);
};

const assertSinglePageFit = async (page: Page, deadline: number): Promise<void> => {
  try {
    const measured = await measuredPage(page, deadline, true);
    if (!measured.fit.fits) {
      throw new BrowserPdfSinglePageFitError(
        `Press one-sheet does not fit one page: ${measured.fit.issues.map((issue) => issue.message).join("; ")}`,
      );
    }
  } catch (error) {
    if (error instanceof BrowserPdfPreflightError && !(error instanceof BrowserPdfSinglePageFitError)) {
      throw new BrowserPdfSinglePageFitError(error.message === "Template render root is missing" ? "single-page sheet root is missing" : error.message);
    }
    throw error;
  }
};

const remainingMs = (deadline: number): number => Math.max(0, deadline - Date.now());

const withinDeadline = async <T>(
  operation: Promise<T>,
  deadline: number,
  onTimeout?: () => void,
): Promise<T> => {
  const remaining = remainingMs(deadline);
  if (remaining === 0) {
    onTimeout?.();
    throw new BrowserPdfTimeoutError();
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          onTimeout?.();
          reject(new BrowserPdfTimeoutError());
        }, remaining);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const releasePageSlot = (): void => {
  const waiter = slotWaiters.shift();
  if (waiter) {
    clearTimeout(waiter.timer);
    waiter.resolve(releasePageSlot);
    return;
  }
  activePages--;
};

const acquirePageSlot = async (deadline: number): Promise<ReleaseSlot> => {
  if (activePages < MAX_CONCURRENT_PAGES) {
    activePages++;
    return releasePageSlot;
  }

  return new Promise<ReleaseSlot>((resolve, reject) => {
    const waiter: SlotWaiter = {
      resolve,
      reject,
      timer: setTimeout(() => {
        const index = slotWaiters.indexOf(waiter);
        if (index >= 0) slotWaiters.splice(index, 1);
        reject(new BrowserPdfTimeoutError());
      }, remainingMs(deadline)),
    };
    slotWaiters.push(waiter);
  });
};

const launchBrowser = async (): Promise<Browser> => {
  const browser = await chromium.launch({ headless: true });
  browser.on("disconnected", () => {
    browserPromise = null;
  });
  return browser;
};

const getBrowser = async (): Promise<Browser> => {
  if (!browserPromise) {
    browserPromise = launchBrowser().catch((error) => {
      browserPromise = null;
      throw error;
    });
  }

  const browser = await browserPromise;
  if (browser.isConnected()) return browser;
  browserPromise = launchBrowser();
  return browserPromise;
};

const createPage = async (browser: Browser, deadline: number): Promise<Page> => {
  const pagePromise = browser.newPage({
    viewport: { width: 816, height: 1056 },
    deviceScaleFactor: 1,
  });
  void pagePromise.then(async (page) => {
    if (remainingMs(deadline) === 0) await page.close().catch(() => undefined);
  }).catch(() => undefined);
  return withinDeadline(pagePromise, deadline);
};

const waitForAssets = async (page: Page, deadline: number): Promise<void> => {
  const cap = Math.min(ASSET_WAIT_CAP_MS, remainingMs(deadline));
  const failures = await withinDeadline(page.evaluate(async (assetTimeoutMs) => {
    const timeout = new Promise<"timeout">((resolve) => {
      window.setTimeout(() => resolve("timeout"), assetTimeoutMs);
    });
    const loaded = Promise.all([
      document.fonts.ready.then(() => "fonts" as const),
      ...[...document.images].map(async (image) => {
        if (!image.complete) {
          await new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          });
        }
        return image.naturalWidth > 0 ? null : image.currentSrc || image.src || "unknown image";
      }),
    ]);
    const result = await Promise.race([loaded, timeout]);
    if (result === "timeout") return ["asset readiness timed out"];
    return result.filter((value): value is string => value !== null && value !== "fonts");
  }, cap), deadline, () => { void page.close().catch(() => undefined); });

  if (failures.length > 0) {
    throw new BrowserPdfPreflightError(
      `Press PDF assets failed to load: ${failures.slice(0, 3).join(", ")}`,
    );
  }
};

const renderOnPage = async (
  browser: Browser,
  options: BrowserPdfOptions,
  deadline: number,
): Promise<Buffer> => {
  let page: Page | null = null;
  try {
    page = await createPage(browser, deadline);
    page.setDefaultTimeout(Math.max(1, remainingMs(deadline)));
    page.setDefaultNavigationTimeout(Math.max(1, remainingMs(deadline)));

    // Block script resources: the live page's hydration can re-render the body AFTER
    // our replaceBodyHtml injection (race: the sheet root vanishes, fit check 400s).
    // SSR HTML + styles render fine without scripts; nothing can overwrite the sheet.
    await page.route("**/*", (route) => {
      if (route.request().resourceType() === "script") return route.abort();
      return route.continue();
    });

    if (options.url) {
      const response = await withinDeadline(
        page.goto(options.url, { waitUntil: "domcontentloaded" }),
        deadline,
        () => { void page?.close().catch(() => undefined); },
      );
      if (!response?.ok()) {
        throw new BrowserPdfPreflightError(
          `Press page render failed with HTTP ${response?.status() ?? "unknown"}`,
        );
      }
    } else {
      await withinDeadline(
        page.setContent(options.html!, { waitUntil: "domcontentloaded" }),
        deadline,
        () => { void page?.close().catch(() => undefined); },
      );
    }

    if (options.documentAttributes || options.replaceBodyHtml !== undefined) {
      await withinDeadline(page.evaluate(
        ({ documentAttributes, replaceBodyHtml }) => {
          for (const [name, value] of Object.entries(documentAttributes ?? {})) {
            document.documentElement.setAttribute(name, value);
          }
          if (replaceBodyHtml !== undefined) document.body.innerHTML = replaceBodyHtml;
        },
        {
          documentAttributes: options.documentAttributes,
          replaceBodyHtml: options.replaceBodyHtml,
        },
      ), deadline, () => { void page?.close().catch(() => undefined); });
    }

    if (options.style) {
      await withinDeadline(page.addStyleTag({ content: options.style }), deadline);
    }
    await waitForAssets(page, deadline);
    await withinDeadline(page.emulateMedia({ media: "print" }), deadline);
    if (options.refineCreditWraps) {
      await withinDeadline(page.evaluate(() => {
        // Inline-only (no named helpers): page.evaluate serializes this callback for the
        // browser; bundler keepNames helpers don't exist there. Drop the trailing "·" from
        // a separator text node when the following no-wrap span starts a new line.
        for (const row of document.querySelectorAll<HTMLElement>("[data-pdf-sheet] .row b")) {
          const spans = [...row.querySelectorAll("span")];
          for (let index = 1; index < spans.length; index++) {
            const current = spans[index];
            const previous = spans[index - 1];
            if (!current || !previous) continue;
            const currentTop = current.getBoundingClientRect().top;
            const previousTop = previous.getBoundingClientRect().top;
            if (currentTop <= previousTop + 2) continue;
            const separator = current.previousSibling;
            if (separator && separator.nodeType === Node.TEXT_NODE && separator.textContent) {
              separator.textContent = separator.textContent.replace(/\s*·\s*$/, " ");
            }
          }
        }
      }), deadline, () => { void page?.close().catch(() => undefined); });
    }
    if (options.singlePage) await assertSinglePageFit(page, deadline);

    const pdf = await withinDeadline(page.pdf({
      width: `${options.pageSize?.widthIn ?? LETTER_WIDTH_IN}in`,
      height: `${options.pageSize?.heightIn ?? LETTER_HEIGHT_IN}in`,
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      ...(options.singlePage
        ? { margin: { top: "0", right: "0", bottom: "0", left: "0" } }
        : {}),
    }), deadline, () => { void page?.close().catch(() => undefined); });
    return Buffer.from(pdf);
  } finally {
    if (page && !page.isClosed()) await page.close().catch(() => undefined);
  }
};

type BrowserResourceEvent = {
  readonly ref: string;
  readonly resourceType: string;
  readonly status: number | null;
  readonly kind: "request-failed" | "http-error" | "readiness-timeout";
  readonly message: string;
};

const TRACKED_RESOURCE_TYPES = new Set(["document", "stylesheet", "font", "image"]);

const waitForTrackedResources = async (
  pending: ReadonlySet<Request>,
  deadline: number,
  notifyOnChange: (waiter: () => void) => void,
): Promise<boolean> => {
  while (pending.size > 0) {
    const remaining = remainingMs(deadline);
    if (remaining === 0) return false;
    const changed = await new Promise<boolean>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(true);
      };
      notifyOnChange(finish);
      if (pending.size === 0) finish();
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(false);
      }, remaining);
    });
    if (!changed && pending.size > 0) return false;
  }
  // Give style recalculation and Playwright's response dispatch one final turn;
  // this closes the acceptance window without polling in fixed intervals.
  const remaining = remainingMs(deadline);
  if (remaining > 0) await new Promise<void>((resolve) => setTimeout(resolve, Math.min(25, remaining)));
  return pending.size === 0;
};

const measuredPage = async (page: Page, deadline: number, singlePage: boolean): Promise<{
  readonly layout: TemplateLayoutGeometry;
  readonly fit: TemplateFit;
}> => {
  const raw = await withinDeadline(page.evaluate((isSinglePage) => {
    const root = isSinglePage
      ? document.querySelector<HTMLElement>("[data-pdf-sheet], .sheet")
      : document.body;
    if (!root) return { missing: true as const };
    const epsilon = 1;
    const bounds = root.getBoundingClientRect();
    const problems: Array<{ code: string; regionId: string | null; message: string }> = [];
    if (isSinglePage && root.scrollWidth > root.clientWidth + epsilon) {
      problems.push({ code: "horizontal-overflow", regionId: root.dataset.templateRegion ?? null, message: "horizontal content overflow" });
    }
    if (isSinglePage && root.scrollHeight > root.clientHeight + epsilon) {
      problems.push({ code: "vertical-overflow", regionId: root.dataset.templateRegion ?? null, message: "vertical content overflow" });
    }
    if (isSinglePage) {
      const outside = [...root.querySelectorAll<HTMLElement>("*")].find((element) => {
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return false;
        const rect = element.getBoundingClientRect();
        return rect.left < bounds.left - epsilon
          || rect.top < bounds.top - epsilon
          || rect.right > bounds.right + epsilon
          || rect.bottom > bounds.bottom + epsilon;
      });
      if (outside) {
        const label = outside.className || outside.tagName.toLowerCase();
        problems.push({ code: "outside-sheet", regionId: root.dataset.templateRegion ?? null, message: `element outside Letter sheet: ${String(label)}` });
      }
      const sheetStyle = getComputedStyle(root);
      const paddingFloor = bounds.bottom - (parseFloat(sheetStyle.paddingBottom) || 0);
      const deepestInFlow = [...root.querySelectorAll<HTMLElement>("*")].reduce((floor, element) => {
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return floor;
        let node: HTMLElement | null = element;
        let anchored = false;
        while (node && node !== root) {
          const position = getComputedStyle(node).position;
          if (position === "absolute" || position === "fixed") { anchored = true; break; }
          node = node.parentElement;
        }
        return anchored ? floor : Math.max(floor, element.getBoundingClientRect().bottom);
      }, bounds.top);
      if (deepestInFlow > paddingFloor + epsilon) {
        const culprit = [...root.querySelectorAll<HTMLElement>("*")]
          .filter((element) => {
            const style = getComputedStyle(element);
            return style.display !== "none" && style.visibility !== "hidden" && style.position !== "absolute" && style.position !== "fixed";
          })
          .sort((left, right) => right.getBoundingClientRect().bottom - left.getBoundingClientRect().bottom)[0];
        const tag = culprit ? `${culprit.tagName.toLowerCase()}.${String(culprit.className)}` : "unknown";
        problems.push({ code: "bottom-padding", regionId: root.dataset.templateRegion ?? null, message: `content paints into the bottom padding: ${Math.round(deepestInFlow - paddingFloor)}px [${tag}]` });
      }
    }
    const regions = [...document.querySelectorAll<HTMLElement>("[data-template-region]")].map((element) => ({
      id: element.dataset.templateRegion ?? "region",
      box: (() => { const rect = element.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }; })(),
      dom: { clientWidth: element.clientWidth, clientHeight: element.clientHeight, scrollWidth: element.scrollWidth, scrollHeight: element.scrollHeight },
    }));
    return {
      missing: false as const,
      root: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
      regions,
      problems,
    };
  }, singlePage), deadline, () => { void page.close().catch(() => undefined); });
  if (typeof raw !== "object" || raw === null || (raw as { missing?: boolean }).missing) {
    throw new BrowserPdfPreflightError("Template render root is missing");
  }
  const value = raw as { root: unknown; regions: unknown; problems: unknown };
  const layout = reportLayout({ root: value.root, regions: value.regions });
  if (!layout) throw new BrowserPdfPreflightError("Template render geometry is invalid");
  const problems = Array.isArray(value.problems)
    ? value.problems.filter((problem): problem is { code: string; regionId: string | null; message: string } =>
      typeof problem === "object" && problem !== null
      && typeof (problem as Record<string, unknown>).code === "string"
      && (typeof (problem as Record<string, unknown>).regionId === "string" || (problem as Record<string, unknown>).regionId === null)
      && typeof (problem as Record<string, unknown>).message === "string")
    : [];
  return {
    layout,
    fit: {
      fits: problems.length === 0,
      issues: problems.map((problem) => ({ code: problem.code, regionId: problem.regionId, message: problem.message })),
    },
  };
};

const renderOnPageWithReport = async (
  browser: Browser,
  options: BrowserPdfOptions,
  captureMode: "layout" | "pdf",
  maxOutputBytes: number,
  deadline: number,
): Promise<BrowserPdfCapture> => {
  let page: Page | null = null;
  const requestedPage = requestedPageFor(options);
  const resourceEvents: BrowserResourceEvent[] = [];
  const intentionalScripts = new Set<string>();
  let browserVersion: string | null = null;
  let capturedLayout: TemplateLayoutGeometry | null = null;
  let capturedFit: TemplateFit | null = null;
  let capturedImages: TemplateImageObservation[] | null = null;
  let capturedPrintDomSha256: string | null = null;
  let requestHandler: ((request: Request) => void) | null = null;
  let requestFailedHandler: ((request: Request) => void) | null = null;
  let responseHandler: ((response: Response) => void) | null = null;
  const pendingResources = new Set<Request>();
  let pendingWaiter: (() => void) | null = null;
  const notifyPendingChange = (waiter: () => void): void => {
    pendingWaiter = waiter;
  };
  const settlePending = (request: Request): void => {
    if (!pendingResources.delete(request)) return;
    const waiter = pendingWaiter;
    pendingWaiter = null;
    waiter?.();
  };
  const readinessFailures: BrowserResourceEvent[] = [];
  const assetDeadline = Math.min(deadline, Date.now() + ASSET_WAIT_CAP_MS);
  const partialCapture = (): BrowserPdfCapture => ({
    pdf: null,
    browserVersion,
    printDomSha256: capturedPrintDomSha256,
    requestedPage,
    observations: {
      layout: capturedLayout ? { status: "observed", value: capturedLayout } : { status: "not-observed", reason: "Browser capture stopped before layout measurement" },
      fit: capturedFit ? { status: "observed", value: capturedFit } : { status: "not-observed", reason: "Browser capture stopped before fit measurement" },
      images: capturedImages ? { status: "observed", value: capturedImages } : { status: "not-observed", reason: "Browser capture stopped before image measurement" },
      resourceFailures: { status: "observed", value: [...resourceEvents, ...readinessFailures].map((event) => ({ ref: event.ref, kind: event.kind, resourceType: event.resourceType, status: event.status, message: event.message })) },
      pdf: { status: "not-observed", reason: "Browser capture stopped before PDF inspection" },
    },
  });
  const addResourceEvent = (event: BrowserResourceEvent): void => {
    if (!TRACKED_RESOURCE_TYPES.has(event.resourceType)) return;
    resourceEvents.push(event);
  };
  try {
    browserVersion = browser.version() || null;
    page = await createPage(browser, deadline);
    page.setDefaultTimeout(Math.max(1, remainingMs(deadline)));
    page.setDefaultNavigationTimeout(Math.max(1, remainingMs(deadline)));
    requestHandler = (request) => {
      if (TRACKED_RESOURCE_TYPES.has(request.resourceType())) pendingResources.add(request);
    };
    requestFailedHandler = (request) => {
      settlePending(request);
      const url = request.url();
      if (request.resourceType() === "script" && intentionalScripts.has(url)) return;
      addResourceEvent({
        ref: safeResourceRef(url),
        resourceType: request.resourceType(),
        status: null,
        kind: "request-failed",
        message: safeResourceMessage(request.failure()?.errorText ?? "request failed"),
      });
    };
    responseHandler = (response) => {
      const status = response.status();
      const responseRequest = response.request();
      settlePending(responseRequest);
      const responseType = responseRequest.resourceType();
      if (responseType === "script" && intentionalScripts.has(response.url())) return;
      if (status >= 400) {
        addResourceEvent({
          ref: safeResourceRef(response.url()),
          resourceType: responseType,
          status,
          kind: "http-error",
          message: safeResourceMessage(`HTTP ${status}`),
        });
      }
    };
    page.on("request", requestHandler);
    page.on("requestfailed", requestFailedHandler);
    page.on("response", responseHandler);
    await page.route("**/*", (route) => {
      if (route.request().resourceType() === "script") {
        intentionalScripts.add(route.request().url());
        return route.abort();
      }
      return route.continue();
    });

    if (options.url) {
      const response = await withinDeadline(page.goto(options.url, { waitUntil: "domcontentloaded" }), deadline, () => {
        void page?.close().catch(() => undefined);
      });
      if (!response?.ok()) throw new BrowserPdfPreflightError(`Press page render failed with HTTP ${response?.status() ?? "unknown"}`);
    } else {
      await withinDeadline(page.setContent(options.html!, { waitUntil: "domcontentloaded" }), deadline, () => {
        void page?.close().catch(() => undefined);
      });
    }
    if (options.documentAttributes || options.replaceBodyHtml !== undefined) {
      await withinDeadline(page.evaluate(({ documentAttributes, replaceBodyHtml }) => {
        for (const [name, value] of Object.entries(documentAttributes ?? {})) document.documentElement.setAttribute(name, value);
        if (replaceBodyHtml !== undefined) document.body.innerHTML = replaceBodyHtml;
      }, { documentAttributes: options.documentAttributes, replaceBodyHtml: options.replaceBodyHtml }), deadline, () => {
        void page?.close().catch(() => undefined);
      });
    }
    if (options.style) await withinDeadline(page.addStyleTag({ content: options.style }), deadline);

    const readiness = await withinDeadline(page.evaluate(async (assetTimeoutMs) => {
      // Reading computed backgrounds forces print-independent style resolution;
      // the browser then tracks those CSS image requests through the host listener.
      void getComputedStyle(document.documentElement).backgroundImage;
      void getComputedStyle(document.body).backgroundImage;
      for (const element of document.querySelectorAll<HTMLElement>("*")) {
        void getComputedStyle(element).backgroundImage;
        void getComputedStyle(element, "::before").backgroundImage;
        void getComputedStyle(element, "::after").backgroundImage;
      }
      const timeout = new Promise<"timeout">((resolve) => window.setTimeout(() => resolve("timeout"), assetTimeoutMs));
      const loaded = Promise.all([
        document.fonts.ready.then(() => "fonts" as const),
        ...[...document.images].map(async (image) => {
          if (!image.complete) await new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          });
          return image.naturalWidth > 0 ? null : image.currentSrc || image.src || "unknown image";
        }),
      ]);
      const result = await Promise.race([loaded, timeout]);
      return result === "timeout" ? { timeout: true, failed: [] as string[] } : { timeout: false, failed: result.filter((value): value is string => value !== null && value !== "fonts") };
    }, Math.max(1, Math.min(ASSET_WAIT_CAP_MS, remainingMs(assetDeadline)))), deadline, () => {
      void page?.close().catch(() => undefined);
    });
    if (!(await waitForTrackedResources(pendingResources, assetDeadline, notifyPendingChange))) {
      readinessFailures.push({ ref: "document", resourceType: "image", status: null, kind: "readiness-timeout", message: "asset readiness timed out" });
    }
    if (readiness && typeof readiness === "object") {
      const value = readiness as { timeout?: unknown; failed?: unknown };
      if (value.timeout === true) readinessFailures.push({ ref: "document", resourceType: "image", status: null, kind: "readiness-timeout", message: "asset readiness timed out" });
      if (Array.isArray(value.failed)) {
        for (const ref of value.failed) if (typeof ref === "string") readinessFailures.push({ ref: safeResourceRef(ref), resourceType: "image", status: null, kind: "request-failed", message: "image readiness failed" });
      }
    }
    await withinDeadline(page.emulateMedia({ media: "print" }), deadline);
    // Print-only styles can trigger a second wave of fonts/images. The reporting
    // path deliberately waits again after media activation before measuring.
    const printReadiness = await withinDeadline(page.evaluate(async (assetTimeoutMs) => {
      void getComputedStyle(document.documentElement).backgroundImage;
      void getComputedStyle(document.body).backgroundImage;
      for (const element of document.querySelectorAll<HTMLElement>("*")) {
        void getComputedStyle(element).backgroundImage;
        void getComputedStyle(element, "::before").backgroundImage;
        void getComputedStyle(element, "::after").backgroundImage;
      }
      const timeout = new Promise<"timeout">((resolve) => window.setTimeout(() => resolve("timeout"), assetTimeoutMs));
      const loaded = Promise.all([
        document.fonts.ready.then(() => "fonts" as const),
        ...[...document.images].map(async (image) => {
          if (!image.complete) await new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          });
          return image.naturalWidth > 0 ? null : image.currentSrc || image.src || "unknown image";
        }),
      ]);
      const result = await Promise.race([loaded, timeout]);
      return result === "timeout" ? { timeout: true, failed: [] as string[] } : { timeout: false, failed: result.filter((value): value is string => value !== null && value !== "fonts") };
    }, Math.max(1, Math.min(ASSET_WAIT_CAP_MS, remainingMs(assetDeadline)))), deadline, () => {
      void page?.close().catch(() => undefined);
    });
    if (!(await waitForTrackedResources(pendingResources, assetDeadline, notifyPendingChange))) {
      readinessFailures.push({ ref: "document", resourceType: "image", status: null, kind: "readiness-timeout", message: "print asset readiness timed out" });
    }
    if (printReadiness && typeof printReadiness === "object") {
      const value = printReadiness as { timeout?: unknown; failed?: unknown };
      if (value.timeout === true) readinessFailures.push({ ref: "document", resourceType: "image", status: null, kind: "readiness-timeout", message: "print asset readiness timed out" });
      if (Array.isArray(value.failed)) for (const ref of value.failed) if (typeof ref === "string") readinessFailures.push({ ref: safeResourceRef(ref), resourceType: "image", status: null, kind: "request-failed", message: "print image readiness failed" });
    }
    if (options.refineCreditWraps) {
      await withinDeadline(page.evaluate(() => {
        for (const row of document.querySelectorAll<HTMLElement>("[data-pdf-sheet] .row b")) {
          const spans = [...row.querySelectorAll("span")];
          for (let index = 1; index < spans.length; index += 1) {
            const current = spans[index]; const previous = spans[index - 1];
            if (!current || !previous || current.getBoundingClientRect().top <= previous.getBoundingClientRect().top + 2) continue;
            const separator = current.previousSibling;
            if (separator?.nodeType === Node.TEXT_NODE && separator.textContent) separator.textContent = separator.textContent.replace(/\s*·\s*$/, " ");
          }
        }
      }), deadline);
    }
    const measured = await measuredPage(page, deadline, options.singlePage ?? false);
    capturedLayout = measured.layout;
    capturedFit = measured.fit;
    const imageRaw = await withinDeadline(page.evaluate(() => {
      const observations: Array<{
        ref: string;
        domBox: { x: number; y: number; width: number; height: number };
        naturalPixels: { width: number; height: number } | null;
        outcome: "ready" | "failed" | "fallback" | "omitted";
        reason: string | null;
      }> = [];
      const observedImages = new Set<HTMLImageElement>();
      const append = (ref: string, element: HTMLElement, image: HTMLImageElement | null): void => {
        if (image) observedImages.add(image);
        const rect = element.getBoundingClientRect();
        const failed = image?.complete === true && image.naturalWidth === 0;
        const omitted = image !== null && !image.complete;
        observations.push({
          ref,
          domBox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          naturalPixels: image ? { width: image.naturalWidth, height: image.naturalHeight } : null,
          outcome: image === null ? "fallback" : failed ? "failed" : omitted ? "omitted" : "ready",
          reason: image === null ? "template fallback is rendered" : failed ? "image is not ready" : omitted ? "image readiness did not complete" : null,
        });
      };
      for (const element of document.querySelectorAll<HTMLElement>("[data-template-image]")) {
        const image = element.matches("img") ? element as HTMLImageElement : element.querySelector<HTMLImageElement>("img");
        append(element.dataset.templateImage ?? "image", element, image);
      }
      // Live pages do not carry template markers. Observe every actual page image
      // with a stable generated ref, while avoiding duplicate marked descendants.
      let liveIndex = 0;
      for (const image of document.images) {
        if (observedImages.has(image)) continue;
        append(`live-image:${liveIndex}`, image, image);
        liveIndex += 1;
      }
      return observations;
    }), deadline);
    const parsedImages = Array.isArray(imageRaw) ? imageRaw.map(reportImage) : null;
    const imagesComplete = parsedImages !== null && parsedImages.every((image): image is TemplateImageObservation => image !== null);
    const images = imagesComplete ? parsedImages : [];
    const imageObservation: BrowserPdfCapture["observations"]["images"] = imagesComplete
      ? { status: "observed", value: images }
      : { status: "not-observed", reason: "Browser image instrumentation returned an invalid observation" };
    if (imagesComplete) capturedImages = images;
    const html = await withinDeadline(page.evaluate(() => document.documentElement.outerHTML), deadline);
    if (typeof html !== "string") throw new BrowserPdfPreflightError("Rendered DOM serialization is unavailable");
    const serialized = new TextEncoder().encode(html);
    if (serialized.byteLength > REPORT_DOM_LIMIT_BYTES) throw new BrowserPdfPreflightError("Rendered DOM exceeds the report serialization limit");
    const printDomSha256 = createHash("sha256").update(serialized).digest("hex");
    capturedPrintDomSha256 = printDomSha256;
    let pdf: Uint8Array | null = null;
    if (captureMode === "pdf" && resourceEvents.length === 0 && readinessFailures.length === 0 && (!options.singlePage || measured.fit.fits)) {
      const serializedPdf = await withinDeadline(page.pdf({
        width: `${requestedPage.widthIn}in`, height: `${requestedPage.heightIn}in`, printBackground: true,
        preferCSSPageSize: true, displayHeaderFooter: false,
        ...(options.singlePage ? { margin: { top: "0", right: "0", bottom: "0", left: "0" } } : {}),
      }), deadline);
      pdf = new Uint8Array(serializedPdf);
      if (pdf.byteLength > maxOutputBytes) throw new BrowserPdfPreflightError("PDF output exceeds the configured byte limit");
    }
    // Finalize failure evidence only after serialization (when requested) and
    // the tracked-resource acceptance window have both closed.
    if (!(await waitForTrackedResources(pendingResources, assetDeadline, notifyPendingChange))) {
      readinessFailures.push({ ref: "document", resourceType: "image", status: null, kind: "readiness-timeout", message: "asset readiness timed out" });
    }
    const events = [...resourceEvents, ...readinessFailures].sort((left, right) => `${left.ref}\u0000${left.resourceType}\u0000${left.status ?? ""}\u0000${left.message}`.localeCompare(`${right.ref}\u0000${right.resourceType}\u0000${right.status ?? ""}\u0000${right.message}`));
    const resourceFailures: TemplateResourceFailure[] = events.map((event) => ({ ref: event.ref, kind: event.kind, resourceType: event.resourceType, status: event.status, message: event.message }));
    const output = resourceFailures.length === 0 ? pdf : null;
    return {
      pdf: output,
      browserVersion,
      printDomSha256,
      requestedPage,
      observations: {
        layout: { status: "observed", value: measured.layout },
        fit: { status: "observed", value: measured.fit },
        images: imageObservation,
        resourceFailures: { status: "observed", value: resourceFailures },
        pdf: captureMode === "layout"
          ? { status: "not-applicable", reason: "PDF serialization skipped in layout mode" }
          : { status: "not-observed", reason: "PDF geometry inspection is performed by the reporting service" },
      },
    };
  } catch (cause) {
    throw new BrowserReportFailure(cause, partialCapture());
  } finally {
    if (page) {
      if (requestHandler) page.off("request", requestHandler);
      if (requestFailedHandler) page.off("requestfailed", requestFailedHandler);
      if (responseHandler) page.off("response", responseHandler);
      if (!page.isClosed()) await page.close().catch(() => undefined);
    }
  }
};

const renderBrowserPage = async (
  browser: Browser,
  options: BrowserPdfOptions,
  deadline: number,
  capture?: { readonly mode: "layout" | "pdf"; readonly maxOutputBytes: number; readonly maxPdfPages: number },
): Promise<Buffer | BrowserPdfCapture> => capture
  ? renderOnPageWithReport(browser, options, capture.mode, capture.maxOutputBytes, deadline)
  : renderOnPage(browser, options, deadline);

const validateBrowserOptions = (options: BrowserPdfOptions): void => {
  if ((options.html == null) === (options.url == null)) throw new TypeError("Browser PDF rendering requires exactly one of html or url");
  if (options.replaceBodyHtml !== undefined && options.url == null) throw new TypeError("Browser PDF body replacement requires a url source");
  const invalidAttribute = Object.keys(options.documentAttributes ?? {}).find((name) => !/^data-[a-z0-9_.:-]+$/i.test(name));
  if (invalidAttribute) throw new TypeError(`Browser PDF document attribute must use a data-* name: ${invalidAttribute}`);
};

/** Render the source-bound adapter and retain structured per-call browser evidence. */
export const renderBrowserPdfWithReport = async (
  options: BrowserPdfOptions,
  capture: { readonly mode: "layout" | "pdf"; readonly maxOutputBytes: number; readonly maxPdfPages: number },
): Promise<Result<BrowserPdfCapture, BrowserPdfCaptureFailure>> => {
  try {
    validateBrowserOptions(options);
    if (!Number.isSafeInteger(capture.maxOutputBytes) || capture.maxOutputBytes <= 0 || !Number.isSafeInteger(capture.maxPdfPages) || capture.maxPdfPages <= 0) {
      return err({ error: new TemplateArtifactError("LIMIT_EXCEEDED", "Browser capture limits are invalid"), capture: null });
    }
    const timeoutMs = options.timeoutMs ?? DEFAULT_RENDER_TIMEOUT_MS;
    const deadline = Date.now() + timeoutMs;
    const releaseSlot = await acquirePageSlot(deadline);
    try {
      let browser = await withinDeadline(getBrowser(), deadline);
      try {
        return ok(await renderBrowserPage(browser, options, deadline, capture) as BrowserPdfCapture);
      } catch (cause) {
        const underlying = cause instanceof BrowserReportFailure ? cause.causeError : cause;
        if (!browser.isConnected() && !(underlying instanceof BrowserPdfPreflightError) && !(underlying instanceof BrowserPdfTimeoutError)) {
          browserPromise = null;
          browser = await withinDeadline(getBrowser(), deadline);
          try {
            return ok(await renderBrowserPage(browser, options, deadline, capture) as BrowserPdfCapture);
          } catch (retryCause) {
            const retryUnderlying = retryCause instanceof BrowserReportFailure ? retryCause.causeError : retryCause;
            const retryError = captureError(retryUnderlying);
            return err({ error: retryError, capture: retryCause instanceof BrowserReportFailure ? retryCause.capture : null });
          }
        }
        const error = captureError(underlying);
        return err({ error, capture: cause instanceof BrowserReportFailure ? cause.capture : null });
      }
    } finally {
      releaseSlot();
    }
  } catch (cause) {
    const error = captureError(cause);
    return err({ error, capture: null });
  }
};

/** Render browser-native HTML/CSS to US Letter using one bounded shared Chromium process. */
export const renderBrowserPdf = async (options: BrowserPdfOptions): Promise<Buffer> => {
  if ((options.html == null) === (options.url == null)) {
    throw new TypeError("Browser PDF rendering requires exactly one of html or url");
  }
  if (options.replaceBodyHtml !== undefined && options.url == null) {
    throw new TypeError("Browser PDF body replacement requires a url source");
  }
  const invalidAttribute = Object.keys(options.documentAttributes ?? {})
    .find((name) => !/^data-[a-z0-9_.:-]+$/i.test(name));
  if (invalidAttribute) {
    throw new TypeError(`Browser PDF document attribute must use a data-* name: ${invalidAttribute}`);
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_RENDER_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  const releaseSlot = await acquirePageSlot(deadline);
  try {
    let browser = await withinDeadline(getBrowser(), deadline);
    try {
      return await renderBrowserPage(browser, options, deadline) as Buffer;
    } catch (error) {
      if (browser.isConnected() || error instanceof BrowserPdfPreflightError || error instanceof BrowserPdfTimeoutError) {
        throw error;
      }
      browserPromise = null;
      browser = await withinDeadline(getBrowser(), deadline);
      return renderBrowserPage(browser, options, deadline) as Promise<Buffer>;
    }
  } finally {
    releaseSlot();
  }
};

/** Probe whether the shared Chromium renderer can launch and report bounded-load state. */
export const getBrowserPdfHealth = async (): Promise<BrowserPdfHealth> => {
  try {
    const browser = await withinDeadline(getBrowser(), Date.now() + 5_000);
    return {
      status: "ok",
      browserVersion: browser.version(),
      activePages,
      queuedPages: slotWaiters.length,
    };
  } catch (error) {
    return {
      status: "unavailable",
      activePages,
      queuedPages: slotWaiters.length,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

/** Close the singleton browser during graceful process shutdown or isolated tests. */
export const closeBrowserPdf = async (): Promise<void> => {
  const pending = browserPromise;
  browserPromise = null;
  if (!pending) return;
  const browser = await pending.catch(() => null);
  if (browser?.isConnected()) await browser.close();
};
