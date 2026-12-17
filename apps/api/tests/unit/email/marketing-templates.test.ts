import { describe, expect, it } from "vitest";

import { UNSUBSCRIBE_LINK_TEXT } from "../../../src/email/templates.js";
import { formatChannelGoLiveEmail } from "../../../src/email/templates/channel-go-live.js";
import { formatGoLiveEmail } from "../../../src/email/templates/go-live.js";
import { formatNewContentEmail } from "../../../src/email/templates/new-content.js";

// ── Fixtures ──

const UNSUBSCRIBE_URL = "https://snc.test/unsubscribe?token=sample-token";
const HOSTILE_NAME = `<img src=x onerror="alert(1)"> & Friends`;

interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

/** Each template rendered with the hostile name and the test's unsubscribe link. */
const templates = [
  {
    name: "go-live",
    reason: "You received this because you follow",
    render: (unsubscribeUrl: string): RenderedEmail =>
      formatGoLiveEmail({
        creatorName: HOSTILE_NAME,
        liveUrl: "https://snc.test/live?channel=ch-1",
        unsubscribeUrl,
      }),
  },
  {
    name: "channel-go-live",
    reason: "you asked to be notified when",
    render: (unsubscribeUrl: string): RenderedEmail =>
      formatChannelGoLiveEmail({
        channelName: HOSTILE_NAME,
        liveUrl: "https://snc.test/live?channel=ch-1",
        unsubscribeUrl,
      }),
  },
  {
    name: "new-content",
    reason: "You received this because you follow",
    render: (unsubscribeUrl: string): RenderedEmail =>
      formatNewContentEmail({
        creatorName: HOSTILE_NAME,
        contentTitle: "Song & Dance",
        contentUrl: "https://snc.test/content/c-1",
        unsubscribeUrl,
      }),
  },
] as const;

// ── Tests ──

describe.each(templates)("the $name email", ({ render, reason }) => {
  const email = render(UNSUBSCRIBE_URL);

  it("carries a plain \"Unsubscribe from all emails\" link in HTML and plain text", () => {
    expect(email.html).toContain(`<a href="${UNSUBSCRIBE_URL}">${UNSUBSCRIBE_LINK_TEXT}</a>`);
    expect(email.text).toContain(`${UNSUBSCRIBE_LINK_TEXT}: ${UNSUBSCRIBE_URL}`);
  });

  it("says why the recipient is being written to, next to the opt-out", () => {
    expect(email.html).toContain(reason);
  });

  it("HTML-escapes every submitted value but leaves the text body readable", () => {
    expect(email.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; Friends");
    expect(email.html).not.toContain("<img");
    expect(email.html).not.toContain('onerror="');
    expect(email.text).toContain(HOSTILE_NAME);
  });
});

describe("unsubscribe footer", () => {
  it("escapes the link target so a URL cannot break out of the href attribute", () => {
    const email = formatGoLiveEmail({
      creatorName: "Creator",
      liveUrl: "https://snc.test/live",
      unsubscribeUrl: 'https://snc.test/unsubscribe?token=a&"onmouseover="x',
    });

    expect(email.html).toContain(`href="https://snc.test/unsubscribe?token=a&amp;&quot;onmouseover=&quot;x"`);
    expect(email.html).not.toContain('"onmouseover="x');
  });
});
