const MAILPIT_URL = (process.env.MAILPIT_URL ?? "http://127.0.0.1:8025").replace(/\/$/, "");
const AVAILABILITY_TIMEOUT_MS = 1_500;
const POLL_INTERVAL_MS = 250;

interface MailpitAddress {
  readonly Address: string;
}

interface MailpitMessageSummary {
  readonly ID: string;
  readonly Subject: string;
  readonly To?: readonly MailpitAddress[] | null;
  readonly ReplyTo?: readonly MailpitAddress[] | null;
}

interface MailpitMessageList {
  readonly messages?: readonly MailpitMessageSummary[];
}

export interface MailpitMessage {
  readonly ID: string;
  readonly Subject: string;
  readonly To?: readonly MailpitAddress[] | null;
  readonly ReplyTo?: readonly MailpitAddress[] | null;
  readonly Text?: string;
  readonly HTML?: string;
}

interface WaitForMailpitMessageOptions {
  /** Exact, case-insensitive recipient. Omit only for a shared inbox such as the studio notification. */
  readonly to?: string;
  /** Exact, case-insensitive `Reply-To`, which names the submitter on a stakeholder notification. */
  readonly replyTo?: string;
  readonly subjectPattern: RegExp;
  /** Optional unique marker for messages sharing a recipient and subject. */
  readonly bodyPattern?: RegExp;
  readonly timeoutMs?: number;
}

const mailpitFetch = async (path: string, timeoutMs: number): Promise<Response> =>
  fetch(`${MAILPIT_URL}${path}`, { signal: AbortSignal.timeout(timeoutMs) });

const hasAddress = (
  addresses: readonly MailpitAddress[] | null | undefined,
  expectedLowercase: string,
): boolean => (addresses ?? []).some((recipient) => recipient.Address.toLowerCase() === expectedLowercase);

/** Return whether the local Mailpit API is reachable for optional email assertions. */
export async function isMailpitAvailable(): Promise<boolean> {
  try {
    const response = await mailpitFetch("/api/v1/messages?limit=1", AVAILABILITY_TIMEOUT_MS);
    return response.ok;
  } catch {
    return false;
  }
}

/** Poll Mailpit until a matching message arrives, then return it with its text and HTML bodies. */
export async function waitForMailpitMessage({
  to,
  replyTo,
  subjectPattern,
  bodyPattern,
  timeoutMs = 15_000,
}: WaitForMailpitMessageOptions): Promise<MailpitMessage> {
  const deadline = Date.now() + timeoutMs;
  const expectedTo = to?.toLowerCase();
  const expectedReplyTo = replyTo?.toLowerCase();

  while (Date.now() < deadline) {
    try {
      const response = await mailpitFetch("/api/v1/messages?limit=100", 2_000);
      if (response.ok) {
        const list = await response.json() as MailpitMessageList;
        const candidates = (list.messages ?? []).filter((message) => {
          subjectPattern.lastIndex = 0;
          return (expectedTo === undefined || hasAddress(message.To, expectedTo))
            && (expectedReplyTo === undefined || hasAddress(message.ReplyTo, expectedReplyTo))
            && subjectPattern.test(message.Subject);
        });

        for (const candidate of candidates) {
          const detailResponse = await mailpitFetch(
            `/api/v1/message/${encodeURIComponent(candidate.ID)}`,
            2_000,
          );
          if (!detailResponse.ok) continue;
          const detail = await detailResponse.json() as MailpitMessage;
          if (bodyPattern) {
            bodyPattern.lastIndex = 0;
            if (!bodyPattern.test(`${detail.Text ?? ""}\n${detail.HTML ?? ""}`)) continue;
          }
          return detail;
        }
      }
    } catch {
      // Mailpit can restart independently of the dev stack; keep polling until the deadline.
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new Error(
    `Timed out waiting for Mailpit message (to=${to ?? "any"}, replyTo=${replyTo ?? "any"}, subject=${subjectPattern})`,
  );
}
