# Email

The API sends every email through one function, `sendEmail()` in `apps/api/src/email/send.ts`, over
SMTP (Nodemailer). Each email belongs to one of two classes, and the class decides whether it must
offer a one-click opt-out:

- **Marketing** email is sent because of a relationship — a follow or a subscription — rather than
  because the recipient just did something. It must carry a working unsubscribe: CAN-SPAM requires
  an opt-out on every commercial email, and Gmail and Yahoo require the `List-Unsubscribe` headers
  of bulk senders or inbox placement degrades.
- **Transactional** email is triggered by the recipient's own action or addressed to them
  individually: a sign-in code, an invitation, a confirmation of something they just submitted. It
  carries no unsubscribe headers, because opting out of it would break the action it belongs to.

## Classification

| Email | Sent by | Class | Unsubscribe headers | "Unsubscribe from all emails" link |
|---|---|---|---|---|
| Creator goes live (`go_live`) | `notification/send` job, `apps/api/src/jobs/handlers/notification-send.ts` | Marketing | yes | yes |
| Channel goes live (`channel_go_live`) | same job | Marketing | yes | yes |
| New content (`new_content`) | same job | Marketing | yes | yes |
| Sign-in codes, password-reset codes and the verify-your-email link | Better Auth in `apps/api/src/auth/auth.ts`: its `emailOTP` plugin through `sendOtpEmail()`, and `emailVerification` | Transactional | no | no |
| Creator invitations | `createInvite()` in `apps/api/src/services/invites.ts` | Transactional | no | no |
| Studio inquiry confirmation and stakeholder alert | `apps/api/src/services/studio-inquiries.ts` | Transactional | no | no |

A new email takes its class from the definitions above. A marketing email must be sent with
`unsubscribeUrl`; a transactional one must not be.

## Sending

`sendEmail()` takes `to`, `subject`, `html`, optional `text` and `replyTo`, and the optional
`unsubscribeUrl`:

- With `unsubscribeUrl`, the message carries
  `List-Unsubscribe: <unsubscribeUrl>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
  The two are always emitted together; there is no way to send one without the other.
- The URL must be absolute `http` or `https` and contain no whitespace or control character, or the
  call throws `EMAIL_INVALID_UNSUBSCRIBE_URL` (500) before anything is sent. It travels in a mail
  header, so a relative or line-broken value is refused rather than cleaned.
- Without `unsubscribeUrl`, the message carries neither header.

The check on characters comes before the URL parse on purpose: the URL parser strips CR, LF and
tab instead of rejecting them, so parsing alone would accept a value that could add a header.

Recipients on the reserved `.test` domain are skipped with an `email_skipped_reserved_domain` event
rather than mailed. `EMAIL_NOT_CONFIGURED` (503) is thrown when `SMTP_HOST` is unset, and
`EMAIL_SEND_FAILED` (502) when the transport fails. SMTP error messages are never logged or thrown,
because they quote recipient addresses; only `errorCode`, `responseCode` and `command` are logged.

## One-click unsubscribe

Every marketing email carries the same opt-out twice, both keyed by a token signed for that one
recipient:

- **For mail clients:** the `List-Unsubscribe` address is
  `<web origin>/api/email/unsubscribe?token=<token>`. A client that supports RFC 8058 posts to it
  without the recipient leaving the inbox; an older client opens it with GET, which only forwards.
- **For people:** the body ends with a plain "Unsubscribe from all emails" link to
  `<web origin>/unsubscribe?token=<token>`, in the HTML and the plain-text body. One link, no sign-in
  and no preference center.

The web origin is `getFrontendBaseUrl()` in `apps/api/src/lib/route-utils.ts`: the first configured
`CORS_ORIGIN`. The one-click address relies on that origin routing `/api/*` to the API, which Caddy
does in every environment. In production the origin must be HTTPS for Gmail and Yahoo to honor the
one-click request.

Both addresses are built in `apps/api/src/email/unsubscribe-links.ts`, which refuses to build a
one-click address from anything that is not shaped like a signed token. The footer itself is
`formatUnsubscribeFooter()` in `apps/api/src/email/templates.ts`, shared by the three marketing
templates under `apps/api/src/email/templates/`.

## The token

`apps/api/src/lib/unsubscribe-token.ts` signs and verifies tokens; no database row is involved, so a
token keeps working across API restarts and deploys.

- **Format:** `<base64url(payload)>.<base64url(signature)>`. The payload is
  `{"v":1,"uid":<user id>,"iat":<seconds>,"exp":<seconds>}`. It holds the user id only, never an
  email address or name.
- **Key:** HMAC-SHA256 under a key derived from `BETTER_AUTH_SECRET` with HKDF-SHA256, salt
  `snc:email-unsubscribe:salt:v1` and info `snc:email-unsubscribe:v1`. The salt and info differ from
  the simulcast and Bandsintown derivations, so the shared secret never produces the same key twice.
  The raw secret is never used as a key.
- **Lifetime:** 90 days, `EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS` in
  `packages/shared/src/notification.ts`. The API signs for that long and the unsubscribe page names
  the same number. 90 days is three times CAN-SPAM's 30-day floor for an opt-out link.
- **Verification:** the shape is checked first, then the signature, in constant time over the payload
  segment exactly as transmitted, and only then is the payload read. A re-encoded payload therefore
  fails as a bad signature instead of being interpreted. A token is refused as `malformed` (wrong
  shape, or claims that do not parse), `tampered` (signature mismatch), `unsupported_version` or
  `expired`. All four answer the request with the same 400 message; the reason exists for logs only.
- **Determinism:** a user signed in the same second gets the same token. There is no nonce.

Rotating `BETTER_AUTH_SECRET` invalidates every unsubscribe link already in recipients' inboxes.
Such a recipient sees the page's invalid-or-expired message and is pointed at their notification
preferences.

## Endpoints

Both routes live in `apps/api/src/routes/email-unsubscribe.routes.ts`, mounted at `/api/email`, and
are public: no session is required or consulted, because CAN-SPAM forbids making an opt-out depend
on an account. The signed token is the only credential. Both answer with `Cache-Control: no-store`
and share a limiter of 30 requests per minute per client address
(`EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX`); only the explicit e2e profile
(`AUTH_RATE_LIMIT_PROFILE=e2e`) raises it.

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/api/email/unsubscribe` | Either an RFC 8058 one-click request — `Content-Type: application/x-www-form-urlencoded`, body `List-Unsubscribe=One-Click`, the token in the query string — or `Content-Type: application/json` with body `{ "token": "…" }` | `200 { "unsubscribed": true }` |
| `GET` | `/api/email/unsubscribe?token=…` | — | `303 See Other` to the confirmation page |

**`POST`** decides by `Content-Type`. The one-click form body must contain
`List-Unsubscribe=One-Click`; other form fields are ignored, as RFC 8058 says a receiver must. Its
token comes from the query string only. Anything else is a `400 VALIDATION_ERROR` before any
processing: a body of another content type, a form body without that field, an empty or missing
token. A token that does not verify is also a `400 VALIDATION_ERROR`, with the fixed message
"Invalid or expired unsubscribe link". Where a field is at fault the error details name it; no
message or detail echoes a submitted value.

**`GET` never changes state.** Mail clients and security scanners fetch links on the recipient's
behalf, so it only redirects. The token is appended to the `Location` only when it already has the
signed-token shape — base64url and one dot, bounded in length — so the header can carry nothing a
caller could smuggle in; a missing or malformed token redirects to `<web origin>/unsubscribe` with
no query.

## What an unsubscribe does

`unsubscribeFromAllEmails()` in `apps/api/src/services/email-unsubscribe.ts` verifies the token and
touches nothing unless it holds. For a user that exists, one transaction then:

1. sets `enabled = false` on `notification_preferences` for every event type in
   `NOTIFICATION_EVENT_TYPES` on the `email` channel, creating a disabled row where none existed;
2. appends one `consent_log` row: `consent_type = "email_unsubscribe"`,
   `policy_version = PRIVACY_POLICY_VERSION`, `consent_text_version = null` (a withdrawal is not
   consent to checkbox copy), and `source = "one_click_unsubscribe"` or `"web_unsubscribe"`
   according to the request shape.

The two writes commit together or not at all. Each accepted request appends its own row: a user who
opts out again after re-enabling leaves a second row. The user row is locked in key-share mode for
the transaction, so an account deleted mid-request reads as absent instead of failing the foreign
keys. A user who no longer exists still gets `200 { "unsubscribed": true }` and writes nothing —
their notification rows went with the account.

Both dispatch paths read the same preference rows, so no further email is enqueued for the user:
`dispatchNotification()` in `apps/api/src/services/notification-dispatch.ts` for `go_live` and
`new_content`, and `dispatchChannelGoLive()` in `apps/api/src/services/notify-dispatch.ts` for
`channel_go_live`. The unsubscribe itself switches off the email channel only. `dispatchNotification()`
creates a recipient's in-app notification alongside the email, however, so a user it no longer
emails gets no in-app notification from that dispatch either. The `consent_log` table is described
in [creators.md](creators.md) and the send job in [job-queues.md](job-queues.md).

## The confirmation page

`/unsubscribe` (`apps/web/src/routes/unsubscribe.tsx`) is public and needs no sign-in. It reads
`?token=…`, explains what unsubscribing covers — go-live and new-content notification email, not
account email such as sign-in codes or invitations — and sends nothing until the recipient presses
"Unsubscribe from all emails". It then posts `{ token }` and shows one of:

- a confirmed status (`role="status"`): the recipient is unsubscribed and the action is gone;
- an invalid-or-expired alert (`role="alert"`) for the endpoint's 400, again with the action gone;
- an alert that the request did not go through, keeping the action so it can be retried.

Without a usable token in the address the page says the link is incomplete and offers no action.
The token is never written into the page. Every state links to `/settings/notifications`, where a
signed-in user can choose fewer emails rather than none.

## Logging

The routes log two audit events, by id only: `email_unsubscribe` (`userId`, `source`, `applied`,
`ip`) and `email_unsubscribe_rejected` (`reason`, `source`, `ip`). No token or query string is ever
logged; see [logging.md](logging.md) for the redaction paths that cover a token logged by accident.
