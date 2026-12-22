CREATE TABLE "founder_contributions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"stripe_checkout_session_id" text,
	"stripe_invoice_id" text,
	"stripe_payment_intent_id" text,
	"stripe_subscription_id" text,
	"cadence" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text DEFAULT 'usd' NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "founder_contributions_stripe_checkout_session_id_unique" UNIQUE("stripe_checkout_session_id"),
	CONSTRAINT "founder_contributions_stripe_invoice_id_unique" UNIQUE("stripe_invoice_id"),
	CONSTRAINT "founder_contributions_cadence_check" CHECK (cadence IN ('monthly', 'one_time')),
	CONSTRAINT "founder_contributions_amount_cents_check" CHECK (amount_cents >= 100),
	CONSTRAINT "founder_contributions_status_check" CHECK (status IN ('completed', 'active', 'past_due', 'canceled')),
	CONSTRAINT "founder_contributions_stripe_source_check" CHECK (stripe_checkout_session_id IS NOT NULL OR stripe_invoice_id IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "founder_supporters" (
	"user_id" text PRIMARY KEY NOT NULL,
	"stripe_customer_id" text,
	"founder_since" timestamp with time zone DEFAULT now() NOT NULL,
	"preference_option" text,
	"preference_other" text,
	"preference_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "founder_supporters_preference_other_check" CHECK (preference_other IS NULL OR preference_option = 'other')
);
--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD COLUMN "custom_price_cents" integer;--> statement-breakpoint
ALTER TABLE "founder_contributions" ADD CONSTRAINT "founder_contributions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "founder_supporters" ADD CONSTRAINT "founder_supporters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "founder_contributions_user_created_idx" ON "founder_contributions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "founder_contributions_stripe_sub_idx" ON "founder_contributions" USING btree ("stripe_subscription_id");--> statement-breakpoint
CREATE INDEX "founder_supporters_since_user_idx" ON "founder_supporters" USING btree ("founder_since","user_id");--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_custom_price_cents_check" CHECK (custom_price_cents IS NULL OR custom_price_cents >= 100);