/**
 * Public copy for the subscription surfaces. The Founder paragraphs are the operator's words and
 * are swapped here, in one place, when they change.
 */

/** Operator copy, verbatim: the startup-phase Founder offer, shown on `/pricing` and Home while Founder mode is on. */
export const FOUNDER_STARTUP_COPY =
  "We're growing a catalogue of interesting content such as interviews, behind-the-scenes footage, and fan interactions as well as offering subscribers early access to events, releases, products and promotions. However, in our startup phase we're instead offering a pay-what-you-want founder subscription if you're eager to support our mission. We don't know yet the full range of benefits this will include, but it will provide you the opportunity to help decide what content and services we focus on next.";

/** Transparent disclosure under the Founder copy on `/pricing`, before checkout. */
export const FOUNDER_BADGE_NOTE = "Includes a Founder badge on your profile and in live chat.";

/** The fixed-plan introduction shown while Founder mode is off. */
export const FIXED_PLAN_SUBHEADING =
  "We intend to grow a catalogue of interesting content like behind-the-scenes access and fan interactions as well as early access to events, releases, products, and promotions. In our startup phase, any support offered helps us build a solid foundation so that we can make the dream of an independent creator cooperative a reality.";

/** Home: the Founder offer's call to action, straight to `/pricing`. Named for what it starts (a Founder Supporter), not the section heading above it. */
export const FOUNDER_CTA_LABEL = "Become a Founder Supporter";

/**
 * Home: the three facts of the Founder offer listed under its call to action. Each states how the offer
 * works today (the pay-what-you-want amount, its Monthly or One-time cadence, the Founder badge) and
 * never a benefit still to be decided, which the startup copy above already says is unknown.
 */
export const FOUNDER_HIGHLIGHTS = ["Pay what you want", "Monthly or one-time", "Founder badge"] as const;
