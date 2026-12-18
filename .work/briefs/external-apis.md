# External APIs

Apply these contracts to outbound third-party HTTP APIs, webhooks, and vendor
SDKs owned by the item.

1. **Keep automated loops hermetic.** Development, tests, and QA use injected
   fakes, checked-in fixtures, local emulators, or explicit vendor sandboxes.
   Make no live vendor calls and run no background dev pollers against live
   accounts. Route live account or credential checks to `operator` tasks or
   `### Needs prerequisites`.
2. **Read cache-first.** Serve each per-visitor request from local storage or
   a cache, not as a live proxy-on-read to the vendor. Refresh cached data
   through bounded manual or scheduled work.
3. **Use polite client defaults.** Set an identifying `User-Agent` where
   appropriate, explicit request timeouts and response-body size bounds,
   conditional `ETag` / `If-Modified-Since` requests when supported, and
   explicit redirect/origin bounds.
4. **Restrain rates and failures.** Honor `429` and `Retry-After`. Bound batch
   size and concurrency, and apply cooldowns on manual and scheduled refreshes.
   Use jittered backoff on transient `5xx` and network errors. Never hot-loop
   retries on `401`, `403`, or `404` until credentials or configuration change.
5. **Respect terms and minimize retention.** Follow provider terms and
   documented API limits. Store only needed fields, preserve required
   attribution and license metadata, and retain no payload beyond its need.
