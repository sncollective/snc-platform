/**
 * Operator-authored copy for the launch landing page, the minimal launch surface's `/`
 * (2026-12-21). Isolated for the pre-launch copy pass. Nothing here may claim a cooperative
 * legal entity: the incorporation is not yet filed.
 */
export const LAUNCH_LANDING_COPY = {
  page: {
    /** The page's `h1`. */
    heading: "Signal to Noise Collective",
    /** Pre-incorporation summary of what S/NC is and does. */
    summary:
      "Signal to Noise Collective is a cooperatively-run community of workers, artists, and supporters striving to define a more virtuous industry for creative arts. We offer recording, production, and artist support services while we build out an independent, ad-free platform to connect creators directly with fans.",
    /** Search and share description, carrying the same claim as the share card. */
    description:
      "A cooperatively-run community of workers, artists, and supporters offering recording, production, and artist support services.",
  },
  studioCta: {
    heading: "Work with S/NC",
    button: "Start a Studio Inquiry",
  },
  mailingList: {
    heading: "Stay in the loop",
    intro: "Get occasional updates on S/NC releases, studio news, and our platform launch.",
  },
} as const;
