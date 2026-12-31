/**
 * Visitor-facing editorial copy for the `/about` page and the shared "What we offer" cards
 * (also rendered on the launch landing page).
 *
 * Every prose block, cooperative-structure point, board bio, and reading link lives here so
 * editorial tweaks stay isolated from layout markup.
 * Copy authored by Kevin Cook (2026-12-21); Madeline Cook bio added 2026-12-21.
 */

// ── Types ──

export interface OfferCardCopy {
  readonly audience: string;
  readonly body: string;
}

export interface CooperativePrinciple {
  readonly title: string;
  readonly body: string;
}

export interface BoardMemberContact {
  readonly prefix: string;
  readonly email: string;
}

export interface BoardMemberAvatar {
  readonly webp: string;
  readonly jpg: string;
  readonly alt: string;
}

export interface BoardMember {
  readonly name: string;
  readonly role: string;
  readonly avatar?: BoardMemberAvatar;
  readonly bio?: readonly string[];
  readonly contact?: BoardMemberContact;
}

export interface FurtherReadingItem {
  readonly to: "/emissions" | "/privacy" | "/studio";
  readonly label: string;
  readonly description: string;
}

// ── Shared "What we offer" cards ──

export const WHAT_WE_OFFER_COPY = {
  heading: "What we offer",
  /** Operator-authored copy, one entry per audience. */
  offers: [
    {
      audience: "For fans",
      body: "An open and honest platform for following artists, a transparent way to support the creative work that S/NC is involved in, events, and content.",
    },
    {
      audience: "For creators",
      body: "Studio and artist services including recording, mixing, and mastering, physical release support, independent publishing, and video and audio production.",
    },
    {
      audience: "For industry professionals",
      body: "Freelance work with a pathway to cooperative membership, collaborators, merch, and events.",
    },
  ] satisfies readonly OfferCardCopy[],
} as const;

// ── About page copy ──

export const ABOUT_COPY = {
  meta: {
    title: "About - S/NC",
    description:
      "Philosophy, cooperative structure, and the people behind Signal to Noise Collective.",
  },
  hero: {
    heading: "What is S/NC?",
    lede: "Signal to Noise Collective is a cooperatively managed community of workers, artists, and supporters. It's the belief that we can build a more virtuous industry for creative arts, and a public experiment in how that might be accomplished.",
  },
  studioStrip: {
    ariaLabel: "S/NC Studio inquiry",
    text: "Interested in recording, mixing, mastering, or production?",
    ctaLabel: "Submit a Studio inquiry",
    to: "/studio/inquire",
  },
  philosophy: {
    heading: "Philosophy",
    paragraphs: [
      "The driving force behind S/NC is the idea that artists deserve control and ownership of their work and its proceeds. Similarly, workers deserve to have a say in the governance of their working conditions and business practices, and to share in the fruits of their labor. Above all, humans deserve dignity and a right to equitable outcomes in life.",
      "We believe that by removing extractive middle-men from the equation we can connect artists to their fans without treating attention as an additional product to be harvested and sold.",
      "These are lofty goals! The bottom line is that we consider financial sustainability to be in service of environmental stewardship and gainful labor, not the other way around, and intend to succeed or fail on those merits.",
    ],
  },
  cooperativeStructure: {
    heading: "Cooperative Structure",
    intro:
      "Signal to Noise Collective is organized in Colorado as a public benefit Limited Cooperative Association (LCA). By definition, this means a handful of things that cannot be stripped from our core identity:",
    principles: [
      {
        title: "Member profit allocation:",
        body: "In a net income year, at least 50% of allocated profits must go to patron members (our workers and creators) in the form of cash payouts or internal capital accounts (member equity accounts built from reinvested earnings and paid out over time as the co-op grows). This allows us to optionally take on investor members with structured returns, but they can never claim a majority of profits or voting control.",
      },
      {
        title: "Member-elected board:",
        body: "The majority of the board of directors will always be elected by and from our worker and creator membership. This means that our operations are governed by the workers and artists who patronize the cooperative with their labor and creativity.",
      },
      {
        title: "One Member, One Vote:",
        body: "Changes to the bylaws can only be made by the rank and file.",
      },
      {
        title: "Public benefit mandate:",
        body: "Our board has a mandated fiduciary duty to balance profit with our stated mission. S/NC benefits the public by providing community access to music and art, and to the means of creating them.",
      },
    ] satisfies readonly CooperativePrinciple[],
    closing:
      "The bylaws outline S/NC as a multi-stakeholder cooperative of voting worker members and creator members, with the option of non-controlling investor members. In practice, we're currently a bootstrapped startup with a big dream, and this structure gives us the ability to bring additional members into the fold and grow sustainably.",
  },
  personnel: {
    heading: "Personnel",
    intro:
      "Co-founders and board of directors: Kevin Cook, Doug Wooldridge, and Madeline Cook.",
    members: [
      {
        name: "Kevin Cook",
        role: "Executive Producer, Website Design and Development, Videography, Photography",
      },
      {
        name: "Doug Wooldridge",
        role: "Lead Engineer (Recording, Mixing, and Mastering), Audio and Podcast Production",
      },
      {
        name: "Madeline Cook",
        role: "Manager (Studio, Business, Press, and Booking), Artists and Repertoire",
        avatar: {
          webp: "/images/team/madeline-cook.webp",
          jpg: "/images/team/madeline-cook.jpg",
          alt: "Madeline Cook",
        },
        bio: [
          "Madeline Cook has spent over a decade embracing the local music scene, going to shows, supporting independent artists, and being endlessly amazed by the talent in this community. She is now bringing that passion to Signal to Noise Collective as Studio Manager.",
          "Before joining S/NC, Madeline built a career in education. Those years built strong skills in communication, collaboration, organization, and managing logistics. Madeline coordinates recording sessions from the first inquiry to the final take. That means helping artists find the right time and making sure everything is ready when they arrive. New artists get a warm welcome and a walkthrough of the space, so they feel at ease and ready to create. Madeline is there to help keep things organized and on schedule, so artists can stay focused on their work. Her genuine enthusiasm and easygoing style help artists relax, connect, and create freely.",
          "Whether booking sessions, connecting artists with opportunities, or cheering from the front row, Madeline is here to help musicians rise above the noise.",
        ],
        contact: {
          prefix: "Contact Madeline at ",
          email: "booking@s-nc.org",
        },
      },
    ] satisfies readonly BoardMember[],
  },
  studioCallout: {
    heading: "Work with S/NC Studio",
    body: "Planning a record, podcast, live session, or video shoot? Share a few details about your project and Madeline will follow up to set up an intro call.",
    primaryCta: {
      label: "Submit a Studio inquiry",
      to: "/studio/inquire",
    },
    secondaryCta: {
      label: "Explore S/NC Studio",
      to: "/studio",
    },
  },
  furtherReading: {
    heading: "Further Reading",
    items: [
      {
        to: "/emissions",
        label: "Emissions",
        description: "Our carbon footprint commitments and ledger.",
      },
      {
        to: "/privacy",
        label: "Privacy Policy",
        description: "What we collect, what we don't, and how we steward your data.",
      },
      {
        to: "/studio",
        label: "S/NC Studio",
        description:
          "Recording, mixing, mastering, audio and video production, and client inquiries.",
      },
    ] satisfies readonly FurtherReadingItem[],
    contactPrefix: "General inquiries: ",
    contactEmail: "info@s-nc.org",
  },
} as const;
