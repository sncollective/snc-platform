# Pattern: Webhook Idempotent Dispatch

Stripe webhook endpoint verifies the signature over the raw body via the service layer, then runs the `payment_events` dedupe insert and every handler inside one `db.transaction`: a replayed event id inserts nothing and is acknowledged; a handler that throws rolls the dedupe row back so Stripe's retry reprocesses the event from scratch.

## Rationale

Stripe can deliver the same event multiple times, and a handler can fail halfway. The old shape — INSERT the dedupe row, catch the unique-constraint error, then run handlers outside any transaction — suppressed the retry when a handler crashed *after* the dedupe row committed: Stripe would resend, see a 200, and the event was lost. Doing both in one transaction makes the dedupe row a receipt of completed work rather than a claim on it. `ON CONFLICT DO NOTHING ... RETURNING` replaces the `23505` catch: inside a PostgreSQL transaction an aborted statement would poison the transaction, whereas the conflict clause returns an empty set for a replay and the callback simply returns. Unknown events are acknowledged after the dedupe row is written, as before.

## Examples

### Example 1: The transactional flow
**File**: `apps/api/src/routes/webhook.routes.ts:321`
```typescript
// Step 1: Read raw body for signature verification (never parse before verifying)
const rawBody = await c.req.text();
const verifyResult = verifyWebhookSignature(rawBody, c.req.header("stripe-signature") ?? "");
if (!verifyResult.ok) throw verifyResult.error;  // → 400 WEBHOOK_SIGNATURE_ERROR
const event = verifyResult.value;

// Step 2: Fetch anything the handlers need from Stripe BEFORE the transaction opens,
// so no external HTTP call runs inside it, and fail here (never guess) when it is unavailable.
const liveSub = await resolveLiveSubscription(event);
if (!liveSub.ok) throw liveSub.error;  // → the Stripe error (502); nothing was written

// Step 3: Dedupe + dispatch atomically
try {
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(paymentEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: paymentEvents.id });
    if (inserted.length === 0) return;  // replayed event: acknowledged, nothing runs
    await dispatchEvent(tx, event, liveSub.value);  // a throw rolls the dedupe row back too
  });
} catch (e) {
  if (e instanceof AppError) throw e;
  rootLogger.error({ err: e }, "Webhook processing failed");
  throw new AppError("INTERNAL_ERROR", "Webhook processing failed", 500);  // Stripe retries
}
return c.json({ received: true as const });
```

### Example 2: Handlers take the transaction handle
**File**: `apps/api/src/routes/webhook.routes.ts:216`
```typescript
const dispatchEvent = async (tx: DbTransaction, event: Stripe.Event, liveSub: RetrievedSubscription | null): Promise<void> => {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      await handleCheckoutCompleted(tx, session);  // fixed plans
      const founderResult = await recordFounderCheckoutCompleted(tx, session, liveSub);  // Founder PWYW
      if (!founderResult.ok) throw founderResult.error;
      break;
    }
    case "invoice.paid":
      await handleInvoicePaid(tx, event.data.object);
      await recordFounderRenewalInvoicePaid(tx, event.data.object);
      // ...
  }
};
```

### Example 3: A live read that must not be guessed
**File**: `apps/api/src/routes/webhook.routes.ts:195`
```typescript
const resolveLiveSubscription = async (event: Stripe.Event): Promise<Result<RetrievedSubscription | null, AppError>> => {
  // Only a paid monthly Founder checkout needs Stripe's state.
  if ((event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded")
    || event.data.object.payment_status !== "paid"
    || founderCheckoutCadence(event.data.object) !== "monthly") {
    return ok(null);
  }
  const sub = event.data.object.subscription;
  const stripeSubscriptionId = typeof sub === "string" ? sub : sub?.id;
  if (!stripeSubscriptionId) return ok(null);  // the handler refuses it inside the transaction
  return retrieveSubscription(stripeSubscriptionId);  // err → the webhook fails before any write
};
```

### Example 4: Handlers stay independently idempotent
**File**: `apps/api/src/services/founder-supporter.ts:414`
```typescript
// Keyed by the Stripe object the row represents: a redelivered or paired event inserts nothing.
await tx.insert(founderContributions).values({ /* ... */ })
  .onConflictDoNothing({ target: founderContributions.stripeCheckoutSessionId });

await tx.insert(userSubscriptions).values({ /* ... */ })
  .onConflictDoNothing({ target: userSubscriptions.stripeSubscriptionId });

await tx.insert(founderContributions).values({ /* renewal, keyed by invoice */ })
  .onConflictDoNothing({ target: founderContributions.stripeInvoiceId });
```

### Example 5: Deduplication table schema (unique PK = Stripe event ID)
**File**: `apps/api/src/db/schema/subscription.schema.ts:90`
```typescript
export const paymentEvents = pgTable("payment_events", {
  id: text("id").primaryKey(),   // Stripe event ID — unique by design
  type: text("type").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});
```

### Example 6: Tests prove the rollback with a real database
**File**: `apps/api/tests/integration/founder-webhook.test.ts`
```typescript
mockRecordFounderCheckoutCompleted.mockImplementationOnce(async () => { throw new Error("handler crashed"); });
const failed = await deliver(event);
expect(failed.status).toBe(500);
expect(await paymentEventExists(event.id)).toBe(false);  // the dedupe row rolled back
expect(await contributionsOf(userId)).toEqual([]);
const retry = await deliver(event);  // Stripe's retry
expect(retry.status).toBe(200);
expect(await contributionsOf(userId)).toHaveLength(1);
```

## When to Use
- Any endpoint that receives Stripe (or other payment provider) webhooks
- Any event-driven system where the same event may be delivered more than once, or a handler may fail after the dedupe check

## When NOT to Use
- Inbound webhooks from fully-idempotent sources where duplicate delivery is impossible
- Internal event buses — use a proper message queue instead

## Common Violations
- Parsing the body with `c.req.json()` before signature verification: the signature is computed over the raw text; JSON re-serialisation would invalidate it
- Running the dedupe INSERT in its own statement outside the transaction and catching `23505`: a handler that fails afterwards leaves a committed dedupe row, and Stripe's retry is acknowledged without reprocessing
- Reading from Stripe inside the transaction: the external call holds a transaction open. Fetch before `db.transaction` and pass the result in
- Defaulting a status when a live read fails: a monthly Founder checkout without its live subscription must fail the webhook (502) so Stripe retries; it must never record a guessed `"active"`
- Writing non-idempotent handlers: the transaction makes a retry possible, and the retry re-runs every handler for the event. Each write is keyed by the Stripe object it represents (`onConflictDoNothing` on the checkout session, subscription or invoice id) so the second run inserts nothing
- Throwing inside a handler on *expected* missing fields: Stripe retries on non-200 responses, causing infinite retry loops. Log and return for data that will never become valid; throw only for state a retry can fix
