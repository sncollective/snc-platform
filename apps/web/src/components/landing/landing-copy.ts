/**
 * Visitor-facing editorial copy for the full-platform landing page (`/`) and hero section.
 *
 * The minimal launch-mode landing page keeps its own separate copy module (`launch-landing-copy.ts`)
 * so unfiled cooperative claims cannot bleed across modes; Founder/subscription copy lives in
 * `components/subscription/founder-copy.ts`.
 */

export const LANDING_COPY = {
  meta: {
    title: "S/NC - Signal to Noise Collective",
    description:
      "A platform cooperative offering media services to creators and connecting artists to fans.",
  },
  hero: {
    heading: "Signal to Noise Collective",
    subheading:
      "A platform cooperative offering media services to creators and connecting artists to fans.",
    constructionNote:
      "We're building a cooperatively-owned community platform and content pipeline for creators. Stay tuned for more.",
    comingSoonBadge: "Coming Soon",
    primaryCta: {
      subscribe: "Subscribe",
      loading: "Loading...",
      explore: "Explore Content",
    },
    secondaryCta: "Browse Free Content",
  },
} as const;
