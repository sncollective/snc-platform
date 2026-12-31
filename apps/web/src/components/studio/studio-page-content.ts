/**
 * All visitor-facing copy, photo slots and gear entries for the `/studio` landing page.
 *
 * Every swap point (copy, photo, gear entry) lives in this one file so an editor changes a
 * value here and nowhere else. Rendered strings on this page never contain an em dash; a unit
 * test pins that so a copy edit cannot reintroduce one. Blocks marked TBD hold deliberately
 * generic draft content until the named owner supplies the real thing.
 */

// ── Photo carousel ──

export interface StudioPhotoSlide {
  readonly id: string;
  /** Short shot title, shown in the placeholder frame and used to label the slide. */
  readonly title: string;
  /** One sentence beneath the frame. */
  readonly caption: string;
  /** Describes the photo for assistive technology; only read when `src` is set. */
  readonly alt: string;
  /**
   * Image URL. `null` renders the editorial placeholder frame instead of a broken image.
   * PHOTO SWAP POINT: drop in a URL per slot (root-relative or absolute) once photos exist.
   */
  readonly src: string | null;
}

export const STUDIO_CAROUSEL_LABEL = "S/NC Studio photos";

/** PHOTO SWAP POINT: four starter slots, each awaiting a real room photo. */
export const STUDIO_PHOTO_SLIDES: readonly StudioPhotoSlide[] = [
  {
    id: "live-room",
    title: "Live Room",
    caption: "The acoustically treated live room, set up for full-band tracking.",
    alt: "The S/NC Studio live room with a drum kit and amplifiers set up for a session.",
    src: null,
  },
  {
    id: "control-room",
    title: "Control Room",
    caption: "Where takes are captured, monitored, and mixed from a calibrated listening position.",
    alt: "The S/NC Studio control room with monitors, a console, and an engineer at the desk.",
    src: null,
  },
  {
    id: "vocal-mic-setup",
    title: "Vocal & Mic Setup",
    caption: "Vocal and instrument mic setups, matched to the voice and the room.",
    alt: "A vocal microphone on a stand with pop filter and headphones in the studio.",
    src: null,
  },
  {
    id: "sessions-in-action",
    title: "Sessions in Action",
    caption: "Artists at work during recent sessions at the studio.",
    alt: "A band recording together in the studio during a session.",
    src: null,
  },
];

// ── Hero ──

export const STUDIO_HERO = {
  heading: "S/NC Studio",
  lede: "A cooperatively run recording studio in Northern Colorado, offering tracking, mixing, mastering, audio and podcast production, and live field recording for artists and creators.",
  primaryCta: {
    label: "Submit a Studio inquiry",
    to: "/studio/inquire",
  },
  /** Shown only while the API reports the free demo offer is open. */
  freeDemoNote: {
    label: "Limited-time offer",
    text: "Ask about a free demo session before you commit to a larger project.",
  },
} as const;

// ── Services ──

export type StudioServiceCardId = "recording" | "podcast" | "live-field" | "video-release";

export interface StudioServiceCard {
  readonly id: StudioServiceCardId;
  readonly title: string;
  readonly summary: string;
  readonly highlights: readonly string[];
}

/**
 * Service cards carry no hourly rates or dollar figures: every project is quoted individually,
 * and `pricingApproach` says so in one calm line below the cards.
 */
export const STUDIO_SERVICES_SECTION = {
  heading: "Services",
  intro: "Four ways we support your project, from first take to release.",
  cards: [
    {
      id: "recording",
      title: "Recording, Mixing & Mastering",
      summary:
        "Tracking in the live room and control room, with mixing and mastering that carry your record through to release.",
      highlights: [
        "Full-band, solo, and voiceover tracking",
        "Mixing with revision rounds built in",
        "Mastering for streaming, vinyl, and CD",
      ],
    },
    {
      id: "podcast",
      title: "Audio & Podcast Production",
      summary:
        "A dedicated multi-mic podcast setup with remote guest recording and full post-production support.",
      highlights: [
        "Multi-mic interview setup",
        "Remote guest recording",
        "Editing, cleanup, and show notes",
      ],
    },
    {
      id: "live-field",
      title: "Live Field Recording",
      summary:
        "On-location multi-track audio capture for live shows, sessions, and community events.",
      highlights: [
        "Multi-track live capture",
        "Multi-camera video recording available",
        "Post-production mixing and editing",
      ],
    },
    {
      id: "video-release",
      title: "Video, Photography & Release Support",
      summary:
        "Video, photo, and physical release support that helps your record look as good as it sounds.",
      highlights: [
        "Session and live performance video",
        "Artist and press photography",
        "Vinyl and CD release coordination",
      ],
    },
  ] satisfies readonly StudioServiceCard[],
  pricingApproach: {
    label: "How pricing works",
    text: "Every project is quoted individually based on its scope. Flexible and sliding-scale options are available, subject to availability and fit with our mission.",
  },
} as const;

// ── Philosophy (TBD) ──

export const STUDIO_PHILOSOPHY = {
  heading: "Audio Production Philosophy",
  attribution: {
    name: "Doug Wooldridge",
    role: "Lead Engineer: Recording, Mixing, and Mastering",
  },
  /** Visible draft marker; remove once the real copy lands. */
  statusLabel: "Draft / TBD",
  statusNote:
    "Placeholder copy. Doug's own words will replace this section before it is finalized.",
  // PHILOSOPHY SWAP POINT (Doug): replace these paragraphs with the real philosophy.
  paragraphs: [
    "Doug's approach to recording, mixing, and mastering, in his own words. This draft stands in until that copy is ready.",
  ],
} as const;

// ── How a session works ──

export interface StudioSessionStep {
  readonly title: string;
  readonly text: string;
}

export const STUDIO_SESSION_STEPS = {
  heading: "How a session works",
  steps: [
    {
      title: "Share your project & intro call with Madeline",
      text: "Send a Studio inquiry with a few details about your project. Madeline, our Studio Manager, replies to set up an intro call and talk scope, timing, and budget.",
    },
    {
      title: "Studio walkthrough & session prep",
      text: "New artists get a walkthrough of the space ahead of the session day, and the rooms are prepped for your setup so you can walk in and play.",
    },
    {
      title: "Tracking, mixing, and delivery",
      text: "Capture takes with Doug at the desk, work through mix revisions, and leave with release-ready masters and assets.",
    },
  ] satisfies readonly StudioSessionStep[],
} as const;

// ── Selected work ──

export type StudioReleaseStatus = "upcoming" | "released";

export interface StudioReleaseCover {
  readonly webp: string;
  readonly jpg: string;
  readonly alt: string;
}

export interface StudioSelectedRelease {
  readonly id: string;
  readonly artist: string;
  readonly release: string;
  /** Drives the card eyebrow ("Upcoming release" vs "Featured credit"). */
  readonly releaseStatus: StudioReleaseStatus;
  /** Release date or window shown in the card metadata line (e.g. "March 2027"). */
  readonly releaseDate: string;
  /** Optional format/edition note (e.g. "Debut LP · Digital & 12\" Vinyl"). */
  readonly format?: string;
  /** Optional S/NC Records catalog number (e.g. "SNCR-007-LP"). */
  readonly catalogNumber?: string;
  /** Optional factual summary of the session and release. */
  readonly summary?: string;
  readonly credits: readonly string[];
  /** Creator handle behind the credit; resolves under `/creators/$creatorId`. */
  readonly creatorHandle: string;
  /**
   * True only for a release the Studio itself recorded: shows the brass "Recorded at S/NC"
   * chip on the card, a claim no other credit may borrow.
   */
  readonly recordedAtStudio: boolean;
  /** Optional square release artwork served from `public/images/releases/`. */
  readonly cover?: StudioReleaseCover;
}

/**
 * Releases featured under "Selected Work". Add new projects to `releases` as they enter
 * production or release; each card renders its own cover art, status, metadata, and credits.
 */
export const STUDIO_SELECTED_WORK = {
  heading: "Selected Work",
  releases: [
    {
      id: "animal-future-survived-by",
      artist: "Animal Future",
      release: "Survived By",
      releaseStatus: "upcoming",
      releaseDate: "March 2027",
      format: "Debut LP · Digital & 12\" Vinyl",
      catalogNumber: "SNCR-007-LP",
      summary:
        "10-track debut album recorded at S/NC Studio in Fort Collins, mixed and mastered for vinyl by Doug Wooldridge, and pressed with Audiodrome Record Pressing.",
      credits: ["Recording", "Mixing", "Mastering", "Vinyl Production"],
      creatorHandle: "animalfuture",
      recordedAtStudio: true,
      cover: {
        webp: "/images/releases/animal-future-survived-by.webp",
        jpg: "/images/releases/animal-future-survived-by.jpg",
        alt: "Album cover for Survived By by Animal Future, featuring hand-painted white lettering over textured red brushwork",
      },
    },
  ] satisfies readonly StudioSelectedRelease[],
} as const;

// ── Gear list ──

export interface StudioGearGroup {
  readonly id: string;
  readonly name: string;
  readonly items: readonly string[];
}

/**
 * GEAR SWAP POINT (Doug): category-level starter entries. Replace each entry with the exact
 * make and model from Doug's gear list; keep the six groups.
 */
export const STUDIO_GEAR_LIST = {
  heading: "Gear List",
  intro: "Starter inventory by category. Exact makes and models are on the way.",
  groups: [
    {
      id: "microphones",
      name: "Microphones",
      items: [
        "Large-diaphragm condensers",
        "Small-diaphragm condensers",
        "Dynamic vocal and instrument mics",
        "Ribbon mics",
        "Drum kit mic set",
      ],
    },
    {
      id: "preamps-outboard",
      name: "Preamps & Outboard",
      items: [
        "Multichannel microphone preamps",
        "Channel strip preamps",
        "Hardware compressors",
        "Equalizers",
        "Direct boxes",
      ],
    },
    {
      id: "conversion-daw",
      name: "Conversion & DAW",
      items: ["Audio interface and converters", "Monitor controller", "DAW workstation", "Session backup drive"],
    },
    {
      id: "monitoring-headphones",
      name: "Monitoring & Headphones",
      items: ["Studio monitors", "Monitor calibration", "Headphone distribution", "Tracking headphones"],
    },
    {
      id: "instruments-backline",
      name: "Instruments & Backline",
      items: ["Drum kit", "Bass amp", "Guitar amps", "Keyboard", "Percussion and small instruments"],
    },
    {
      id: "video-field-capture",
      name: "Video & Field Capture",
      items: [
        "Portable field recorder",
        "Camera bodies and lenses",
        "Tripods and supports",
        "Audio-for-video kit",
      ],
    },
  ] satisfies readonly StudioGearGroup[],
} as const;

// ── Team ──

export interface StudioTeamMember {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  /** Direct contact address; rendered as a `mailto:` link when present. */
  readonly email?: string;
}

export const STUDIO_TEAM = {
  heading: "Studio Team",
  members: [
    { id: "doug", name: "Doug Wooldridge", role: "Lead Engineer" },
    { id: "madeline", name: "Madeline Cook", role: "Studio Manager", email: "booking@s-nc.org" },
    { id: "kevin", name: "Kevin Cook", role: "Executive Producer, Video & Photography" },
  ] satisfies readonly StudioTeamMember[],
  aboutLink: { to: "/about", label: "Meet the full cooperative on About" },
} as const;
