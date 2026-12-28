import { afterEach, describe, expect, it, vi } from "vitest";

const CONFIG_MODULE = "../../../src/config.js";
const TEMPLATES_MODULE = "../../../src/email/templates.js";
const UNSUBSCRIBE_URL = "https://snc.test/unsubscribe?token=sample-token";
const REASON_HTML = "You received this because you follow an S/NC creator.";

const importFooter = async (configuredPostalAddress?: string) => {
  vi.doMock(CONFIG_MODULE, () => ({
    config: { ORGANIZATION_POSTAL_ADDRESS: configuredPostalAddress },
  }));
  const { formatUnsubscribeFooter } = await import(TEMPLATES_MODULE);
  return formatUnsubscribeFooter;
};

afterEach(() => {
  vi.doUnmock(CONFIG_MODULE);
  vi.resetModules();
});

describe("commercial email postal address", () => {
  it("uses the configured address by default, escaping HTML and preserving plain text", async () => {
    const postalAddress = "PO Box <42> & \"Main\" 'Floor', Detroit, MI 48201";
    const formatUnsubscribeFooter = await importFooter(postalAddress);

    const footer = formatUnsubscribeFooter(REASON_HTML, UNSUBSCRIBE_URL);

    expect(footer.html).toContain(
      "PO Box &lt;42&gt; &amp; &quot;Main&quot; &#39;Floor&#39;, Detroit, MI 48201",
    );
    expect(footer.html).not.toContain("PO Box <42>");
    expect(footer.html).toContain(`href="${UNSUBSCRIBE_URL}"`);
    expect(footer.text).toBe(
      `${postalAddress}\nUnsubscribe from all emails: ${UNSUBSCRIBE_URL}`,
    );
  });

  it("accepts an explicit address instead of the configured default", async () => {
    const formatUnsubscribeFooter = await importFooter("Configured address");

    const footer = formatUnsubscribeFooter(
      REASON_HTML,
      UNSUBSCRIBE_URL,
      "Explicit <address> & company",
    );

    expect(footer.html).toContain("Explicit &lt;address&gt; &amp; company");
    expect(footer.html).not.toContain("Configured address");
    expect(footer.text).toContain("Explicit <address> & company");
  });

  it("omits the address cleanly when it is not configured", async () => {
    const formatUnsubscribeFooter = await importFooter();

    const footer = formatUnsubscribeFooter(REASON_HTML, UNSUBSCRIBE_URL);

    expect(footer.html.match(/<p\b/g)).toHaveLength(1);
    expect(footer.html).not.toMatch(/<p[^>]*>\s*<\/p>/);
    expect(footer.html).not.toContain("undefined");
    expect(footer.text).toBe(`Unsubscribe from all emails: ${UNSUBSCRIBE_URL}`);
  });
});
