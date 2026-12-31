/**
 * Visitor-facing editorial copy for the `/emissions` standing stance page.
 *
 * Prose authored by Kevin Cook (2026-12-20; revised 2026-12-22). Kept separate from the route
 * shell so editorial updates touch only this data module.
 */

export const EMISSIONS_COPY = {
  meta: {
    title: "Emissions - S/NC",
    description: "Our carbon footprint commitments and ledger.",
  },
  heading: "Emissions",
  lede: "At S/NC we believe in environmental stewardship as part of our commitment to sustainable business practices, and working with goods, services, and artists who hold similar values. To that end, S/NC will be transparently disclosing our efforts to stay true to these causes so our community is fully informed on the provenance and impact of everything you find on this platform. Please help keep us honest so we can grow together.",
  footprint: {
    heading: "What creates our footprint",
    body: "Our footprint is driven by digital infrastructure (servers, storage, transcoding, streaming), studio operations, transportation, and physical runs like vinyl pressings, merch, shipping, etc. We're working to minimize our impact in all of these areas, and offset or sequester carbon as best we can without greenwashing.",
  },
  ledger: {
    heading: "Where our ledger stands",
    body: "It's frankly difficult to build an honest ledger in all of these areas, and we want to post solid numbers and methodology rather than guesswork, so this page is currently a placeholder.",
  },
  currentActions: {
    heading: "What we're doing now",
    beforeLink: "For now, I can say that our first vinyl press run is with ",
    partnerLink: {
      label: "Audiodrome Vinyl",
      href: "https://www.audiodromevinyl.com/our-philosophy",
    },
    afterLink:
      ", who is currently in the process of sourcing Evo Vinyl (a bio-PVC alternative) and uses recycled water, solar energy, and reusable gloves, among other sustainable practices. Any merch that we offer will be with partners who offer ethically sourced and environmentally friendly materials. I look forward to providing more details in the future.",
    signOff: {
      author: "Kevin Cook",
      role: "Executive Producer",
    },
  },
} as const;
