-- Custom SQL migration file, put your code below! --
-- Seed the one canonical platform plan that monthly Founder Supporter subscriptions are
-- recorded against. It is inactive and priced at 0 on purpose: public plan lists and join
-- pages only ever show active plans, and each supporter's pay-what-you-want amount lives in
-- "user_subscriptions"."custom_price_cents". Idempotent: re-running never overwrites an
-- existing row.

INSERT INTO "subscription_plans" ("id", "name", "type", "creator_id", "stripe_price_id", "price", "interval", "active")
VALUES ('plan_founder_monthly', 'Founder Supporter', 'platform', NULL, 'price_founder_pwyw', 0, 'month', false)
ON CONFLICT ("id") DO NOTHING;
