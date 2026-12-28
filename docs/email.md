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
| Mailing-list confirmation (double opt-in) | `subscribeToMailingList()` in `apps/api/src/services/mailing-list.ts` | Transactional | no | no |

A new email takes its class from the definitions above. A marketing email must be sent with
`unsubscribeUrl`; a transactional one must not be.

## Commercial postal address

`ORGANIZATION_POSTAL_ADDRESS` holds the organization's complete physical postal address for
CAN-SPAM commercial-email footers. The API trims the configured value, rejects an empty or
whitespace-only value, and leaves it undefined when unset. Set it to a deliverable postal address,
including any PO Box, city, state and postal code needed for delivery.

When configured, all three marketing templates render the address alongside their unsubscribe
link: HTML-escaped in the HTML body and unescaped in the plain-text body. When unset, the footer
omits it without leaving an empty paragraph or blank text line. Transactional email does not use
this footer and remains non-promotional.

A production API startup without the setting logs a Pino warning with event
`organization_postal_address_missing`; it does not refuse startup, so a minimal deployment can
still launch before the address is available. The warning names only the missing setting, never an
address value.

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
token keeps working across API restarts and deploys. One envelope carries two kinds of token,
told apart by the signed `v`:

- **Format:** `<base64url(payload)>.<base64url(signature)>`. A user token's payload is
  `{"v":1,"uid":<user id>,"iat":<seconds>,"exp":<seconds>}`; a mailing-list token's is
  `{"v":2,"kind":"mailing_list","sid":<subscriber id>,"iat":<seconds>,"exp":<seconds>}`. Either
  holds an opaque id only, never an email address or name. A token of one version is refused as
  the other: each version's claims are read strictly, and the claims schema of one admits nothing
  of the other's. The user token's wire format is unchanged from before mailing-list tokens
  existed, so links already in recipients' inboxes keep verifying.
- **Key:** HMAC-SHA256 under a key derived from `BETTER_AUTH_SECRET` with HKDF-SHA256, salt
  `snc:email-unsubscribe:salt:v1` and info `snc:email-unsubscribe:v1`, shared by both versions.
  The salt and info differ from the simulcast, Bandsintown and mailing-list-confirm derivations,
  so the shared secret never produces the same key twice. The raw secret is never used as a key.
- **Lifetime:** 90 days, `EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS` in
  `packages/shared/src/notification.ts`. The API signs for that long and the unsubscribe page names
  the same number. 90 days is three times CAN-SPAM's 30-day floor for an opt-out link.
- **Verification:** the shape is checked first, then the signature, in constant time over the payload
  segment exactly as transmitted, and only then is the payload read. A re-encoded payload therefore
  fails as a bad signature instead of being interpreted. A token is refused as `malformed` (wrong
  shape, or claims that do not parse), `tampered` (signature mismatch), `unsupported_version` or
  `expired`. All four answer the request with the same 400 message; the reason exists for logs only.
- **Determinism:** a user signed in the same second gets the same token. There is no nonce.

The confirmation link of the mailing list is a different token altogether, signed under its own
HKDF domain; see [Mailing list](#mailing-list).

Rotating `BETTER_AUTH_SECRET` invalidates every unsubscribe link already in recipients' inboxes.
Such a recipient sees the page's invalid-or-expired message and is pointed at their notification
preferences.

## Endpoints

Both routes live in `apps/api/src/routes/email-unsubscribe.routes.ts`, mounted at `/api/email`, and
are public: no session is required or consulted, because CAN-SPAM forbids making an opt-out depend
on an account. The signed token is the only credential, and a user token and a mailing-list token
are honored alike. Both answer with `Cache-Control: no-store`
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
touches nothing unless it holds. Whichever kind of token it is, the row it names is read under a
lock to resolve an address, and one transaction then opts that address out of account and
mailing-list email and clears Studio newsletter intent, matched on `lower(email)`:

1. for every account with the address, `enabled = false` on `notification_preferences` for every
   event type in `NOTIFICATION_EVENT_TYPES` on the `email` channel (a disabled row is created where
   none existed), and one `consent_log` row per account: `consent_type = "email_unsubscribe"`,
   `policy_version = PRIVACY_POLICY_VERSION`, `consent_text_version = null` (a withdrawal is not
   consent to checkbox copy), and `source = "one_click_unsubscribe"` or `"web_unsubscribe"`
   according to the request shape;
2. for the mailing-list subscriber with the address, `status = 'unsubscribed'` with
   `unsubscribed_at` set, and one `mailing_list_consent_events` row with the same `source`, unless
   the subscriber is already `unsubscribed`, in which case nothing is appended: that history
   records transitions, and this one already happened;
3. for every matching Studio inquiry still carrying newsletter consent, `newsletter_opt_in` is
   set to `false` and `newsletter_consent_text_version` and `newsletter_policy_version` are
   cleared together, preserving the inquiry's consent-evidence constraint.

"Unsubscribe from all emails" is therefore true for a person present in both account and
mailing-list stores, whichever link they used, and Studio inquiry flags cannot drift back to an
opt-in after that withdrawal. All writes commit together or not at all. Each accepted request
appends its own `consent_log` row: a user who opts out again after re-enabling leaves a second
row behind. The
row the token named is locked for the transaction (key-share for an account, update for a
subscriber), so an account deleted mid-request reads as absent instead of failing the foreign keys.

When the row the token names no longer exists, its address cannot be resolved, so nothing is
written and the request still succeeds with `200 { "unsubscribed": true }`: the account's rows
went with the account, and a deleted subscriber is already gone.

Both dispatch paths read the same preference rows, so no further email is enqueued for the user:
`dispatchNotification()` in `apps/api/src/services/notification-dispatch.ts` for `go_live` and
`new_content`, and `dispatchChannelGoLive()` in `apps/api/src/services/notify-dispatch.ts` for
`channel_go_live`. The unsubscribe itself switches off the email channel only. `dispatchNotification()`
creates a recipient's in-app notification alongside the email, however, so a user it no longer
emails gets no in-app notification from that dispatch either. The `consent_log` table is described
in [creators.md](creators.md) and the send job in [job-queues.md](job-queues.md).

## Mailing list

The mailing list is double opt-in: a signup creates nothing sendable until the person confirms
through a link mailed to the address. `apps/api/src/services/mailing-list.ts` owns the behaviour
and `packages/shared/src/mailing-list.ts` the contracts (`MAILING_LIST_STATUSES`,
`MAILING_LIST_CONSENT_EVENT_TYPES`, `MAILING_LIST_CONSENT_SOURCES`, the request and response
schemas).

### Records

Two tables in `apps/api/src/db/schema/mailing-list.schema.ts`:

- `mailing_list_subscribers` is the current state of one address: `id`, `email`, `name`, `status`
  (`pending`, `active` or `unsubscribed`), `confirmed_at`, `unsubscribed_at`,
  `last_confirmation_sent_at`, `created_at`, `updated_at`. A unique index on `lower(email)` holds
  one row per address across casings, so a resubmission in another casing resolves to the same
  row. A `CHECK` keeps `status` and its evidence in step: a `pending` row has confirmed nothing
  and withdrawn nothing, an `active` row has a confirmation and no withdrawal, and an
  `unsubscribed` row carries the instant it was withdrawn.
- `mailing_list_consent_events` is the append-only history: one row per `requested`, `confirmed`,
  `unsubscribed` or `admin_unsubscribed` transition, with `policy_version` and
  `consent_text_version` recording the copy a confirmation agreed to (a withdrawal writes no text
  version), a `source` (`web_subscribe`, `email_confirm`, `one_click_unsubscribe`,
  `web_unsubscribe` or `admin`), and `created_at`. Rows are never updated and disappear only with
  their subscriber (`ON DELETE CASCADE`). Both tables' `CHECK` constraints on status, event type
  and source are written from the shared registry by the schema module.

A signup and its confirmation record `PRIVACY_POLICY_VERSION` and
`CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION` from `packages/shared/src/consent.ts`; a submission
that sends any other value is refused before anything is read.

### Sign up and confirm

Both routes live in `apps/api/src/routes/mailing-list.routes.ts`, mounted at `/api/mailing-list`,
and are public. Neither has a `GET`, so a mail scanner fetching a link can neither sign up nor
confirm anything: the web confirmation page (`/mailing-list/confirm`) reads the token from its
own address and posts it.

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/api/mailing-list/subscribe` | `{ name, email, consent: true, policyVersion, consentTextVersion }` | `201 { "submitted": true }` |
| `POST` | `/api/mailing-list/confirm` | `{ token }`; sends `Cache-Control: no-store` | `200 { "confirmed": true }` |

**`POST /subscribe`** answers every accepted submission with the same `201`, whether the address
is new, pending, active or unsubscribed and whether or not an email was sent, so the response
cannot be used to learn whether an address is on the list. One transaction decides and writes:

- an address not yet in the table is inserted `pending` with `last_confirmation_sent_at` set, and
  a `requested` event is appended;
- an address that exists is read under a row lock. An `active` row is left completely untouched and
  no email is sent. A `pending` row takes the submitted `name`, so a later resubmission by the
  address owner replaces a name a third party typed. An `unsubscribed` row stays `unsubscribed`
  until its link is confirmed;
- for a `pending` or `unsubscribed` row whose last confirmation email is at least five minutes
  old (`MAILING_LIST_CONFIRMATION_RESEND_COOLDOWN_MS`), `last_confirmation_sent_at` is set, a
  `requested` event is appended and a confirmation email is sent; inside that window nothing more
  is written.

Two simultaneous first-time submissions do not race: the loser's `INSERT ... ON CONFLICT
(lower(email)) DO NOTHING` waits for the winner to commit, then reads the fresh
`last_confirmation_sent_at` under the lock and sends nothing, so an address gets at most one
email per cooldown window.

The confirmation email is handed to the transport after the transaction commits and **not
awaited**, so a slow or down relay is never a timing oracle for whether an address is known and
never turns the `201` into a failure. With no `SMTP_HOST` configured the send is skipped with a
warning and the signup stays recorded. The email (`buildMailingListConfirmEmail()` in
`apps/api/src/email/templates.ts`) is transactional and repeats nothing the submitter typed: no
`name`, so S/NC mail cannot be used to relay a third party's text to an unverified address.

**`POST /confirm`** verifies a signed confirmation token (`apps/api/src/lib/mailing-list-confirm-token.ts`:
the same envelope as an unsubscribe token, payload `{"v":1,"sid","pv","cv","iat","exp"}` with
`iat`/`exp` in milliseconds and `exp = iat + 48 hours` — `MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS` —
signed under HKDF salt `snc:mailing-list-confirm:salt:v1` and info `snc:mailing-list-confirm:v1`,
a domain of its own, so a confirmation link never verifies as an unsubscribe token or the
reverse). `sid` names the subscriber and `pv`/`cv` the copy the person agreed to at signup. Under
a row lock, a `pending` or `unsubscribed` row becomes `active` with `confirmed_at` set and
`unsubscribed_at` cleared, and a `confirmed` event carrying `pv` and `cv` is appended; an
`active` row is left as it is. A link issued at or before the row's `unsubscribed_at` is refused:
it predates the opt-out, and only a link from a signup made after it may reactivate the address.
Malformed, tampered, expired and superseded links, and links for a subscriber who no longer
exists, are all the same `400 VALIDATION_ERROR` with the fixed message "Invalid or expired
confirmation link"; the reason exists for logs only.

### Studio inquiry opt-in

A Studio inquiry with `newsletterOptIn` also passes the submitted name, email address (matched
case-insensitively), current privacy-policy version, and Studio consent-text version through
`subscribeToMailingList()`. The same pending/active/unsubscribed rules and confirmation cooldown
apply, and the confirmation token carries the Studio copy the visitor actually accepted. The
inquiry always keeps its uniform public success response, whether the address is new, already
known, or a confirmation email cannot be sent. The form tells the visitor that a separate
confirmation is required before the subscription starts.

### Managing the list

`apps/api/src/routes/admin-mailing-list.routes.ts`, mounted at `/api/admin/mailing-list`; every
route chains `requireAuth` then `requireRole("admin")`.

| Method | Path | Response |
|---|---|---|
| `GET` | `/api/admin/mailing-list?status=active\|pending\|unsubscribed\|all&limit=&cursor=` | `{ items, nextCursor, counts: { active, pending, unsubscribed, total } }`, newest-first by keyset on `(created_at, id)`; the counts cover the whole list whatever the filter. `Cache-Control: no-store`. |
| `GET` | `/api/admin/mailing-list/export` | The active subscribers as RFC 4180 CSV (CRLF, header row), most recently confirmed first: `name,email,confirmedAt,unsubscribeUrl`. `Cache-Control: no-store`. |
| `POST` | `/api/admin/mailing-list/:id/unsubscribe` | `200 { "unsubscribed": true }`; sets `unsubscribed` and appends `admin_unsubscribed`. `404` for an unknown id. |
| `DELETE` | `/api/admin/mailing-list/:id` | `200 { "deleted": true }`; erases the subscriber and, through the cascade, every consent event. `404` for an unknown id. |

Each export row carries a freshly signed mailing-list unsubscribe token for its subscriber, in a
`<web origin>/unsubscribe?token=` address that stays valid for the usual 90 days, so a campaign
sent from the export has a working opt-out. The export therefore leaves the system with a live
opt-out link per recipient and is treated as sensitive. A field a spreadsheet would read as a
formula (`=`, `+`, `-` or `@`, also behind leading whitespace) is prefixed with an apostrophe;
fields are quoted per RFC 4180.

The web app's `/admin/mailing-list` page (`apps/web/src/routes/admin/mailing-list.tsx`) calls these
four routes: counts and a status filter, one page of subscribers at a time, the export behind an
**Export active CSV** button labelled with the warning above, and per-row unsubscribe and delete
actions behind a confirmation dialog.

### E2E token helper

A Playwright run has no inbox to read the confirmation email from. Under the e2e test-control
profile (`TEST_CONTROL_PROFILE=e2e` and the `x-test-control-secret` header; see
[auth.md](auth.md)), `POST /api/test-control/mailing-list-tokens` with `{ email }` returns
`{ subscriberId, confirmToken, unsubscribeToken }` for a subscriber who has already signed up, so
a run can exercise the real confirm and unsubscribe endpoints with real signed links. It serves
only reserved `e2e-mailing-list-*@example.com` addresses, so it can never mint a working link for
a real subscriber, and answers `400` for any other address and `404` when no subscriber has it.
`apps/e2e/tests/mailing-list.spec.ts` drives the whole journey with it: signup, the confirmation
page (opening it subscribes nobody; the button does), the admin list, the CSV export's
`unsubscribeUrl`, the `/unsubscribe` page with that token, and the admin erasure.

## The confirmation page

`/unsubscribe` (`apps/web/src/routes/unsubscribe.tsx`) is public and needs no sign-in. It reads
`?token=…`, explains what unsubscribing covers — go-live and new-content notification email and
mailing-list updates, not account email such as sign-in codes or invitations — and sends nothing
until the recipient presses
"Unsubscribe from all emails". It then posts `{ token }` and shows one of:

- a confirmed status (`role="status"`): the recipient is unsubscribed and the action is gone;
- an invalid-or-expired alert (`role="alert"`) for the endpoint's 400, again with the action gone;
- an alert that the request did not go through, keeping the action so it can be retried.

Without a usable token in the address the page says the link is incomplete and offers no action.
The token is never written into the page. Every state links to `/settings/notifications`, where a
signed-in user can choose fewer emails rather than none; an invalid, expired or missing token also
names `admin@s-nc.org`, because a mailing-list subscriber has no account and so no preferences page
to fall back on.

## Logging

The unsubscribe routes log two audit events, by id only: `email_unsubscribe` (`userId` and
`subscriberId`, whichever the token named and `null` for the other, `source`, `applied`, `ip`) and
`email_unsubscribe_rejected` (`reason`, `source`, `ip`). The mailing-list routes log
`mailing_list_subscribe` (`subscriberId`, `confirmationSent`, `ip`),
`mailing_list_confirm_rejected` (`reason`, the `subscriberId` a verified link named, `ip`) and
`mailing_list_confirmed` (`subscriberId`, `transition`); the admin routes log
`mailing_list_exported` (`actorId`, `rowCount`, `ip`), `mailing_list_admin_unsubscribed` and
`mailing_list_admin_deleted` (`actorId`, `subscriberId`, `ip`). No token, email address, name or
query string is ever logged; see [logging.md](logging.md) for the redaction paths that cover a
token logged by accident.
