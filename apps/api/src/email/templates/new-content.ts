import { escapeHtml, formatUnsubscribeFooter } from "../templates.js";

// ── Public Types ──

export interface NewContentEmailData {
  readonly creatorName: string;
  readonly contentTitle: string;
  readonly contentUrl: string;
  /** Confirmation page behind the "Unsubscribe from all emails" link. */
  readonly unsubscribeUrl: string;
}

// ── Public API ──

/** Format a new content notification email. */
export const formatNewContentEmail = (
  data: NewContentEmailData,
): { subject: string; html: string; text: string } => {
  const name = escapeHtml(data.creatorName);
  const title = escapeHtml(data.contentTitle);
  const url = escapeHtml(data.contentUrl);
  const footer = formatUnsubscribeFooter(
    `You received this because you follow ${name} on S/NC.`,
    data.unsubscribeUrl,
  );
  return {
    subject: `New from ${data.creatorName}: ${data.contentTitle}`,
    html: `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>New from ${name}</h2>
      <p><strong>${title}</strong></p>
      <p>
        <a href="${url}"
           style="display: inline-block; padding: 12px 24px; background: #1a1a1a; color: #fff; text-decoration: none; border-radius: 6px;">
          Watch / Listen
        </a>
      </p>
      ${footer.html}
    </div>
  `,
    text: `New from ${data.creatorName}: ${data.contentTitle}\n\n${data.contentUrl}\n\n${footer.text}`,
  };
};
