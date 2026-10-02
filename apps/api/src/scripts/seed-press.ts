import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import type { PressContent } from "@snc/shared";

import { db, sql } from "../db/connection.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { publishPressConfig, upsertPressConfig } from "../services/press.js";

if (process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Error: set ALLOW_DEMO_SEED=true to run the press seed.");
  process.exit(1);
}

const ANIMAL_FUTURE_PRESS_CONTENT: PressContent = {
  enabled: true,
  template: "A",
  tagline: "New single “It’s a Scam” out Oct 29 · debut LP “Survived By” in 2027",
  members: [
    { name: "LeAnna Warren", role: "vocals, electric guitar", bio: "Playful command of unapologetic lyrics and soaring melodies." },
    { name: "Charles Tyrie", role: "drums", bio: "Bringing a technical backbone energized by punk chops." },
    { name: "Jarod Ford", role: "bass", bio: "Muscling low-end beneath the fury." },
    { name: "Connor Mandli", role: "electric guitar", bio: "Taming the dissonance via creative expressions and tones." },
  ],
  gallery: [],
  shortBio:
    "Socially conscious rock from Fort Collins, Colorado. Raw, funny, unpredictable, and aimed where it hurts.",
  longBio:
    "Fueled by the fury of the forgotten, Animal Future crafts music tackling mental health, addiction, and the dehumanizing weight of a corporate-run world. Their sound runs from indie rock to grungy pop and old-school punk, with eclectic, shoegazing soundscapes evoking a distorted sense of time and place.\n\nFronted by a female vocalist who swings from Paramore-level belting to unapologetic screams, the four-piece draws comparisons to Modest Mouse, Pixies, and Yeah Yeah Yeahs — sharp humor and electric energy that turn every show into a rallying cry for individuality and compassion, for people and the planet.",
  forFansOf: [
    "IDLES",
    "Radiohead",
    "Modest Mouse",
    "Pixies",
    "Yeah Yeah Yeahs",
    "Paramore",
  ],
  streamingLinks: [
    {
      service: "spotify",
      label: "Spotify",
      url: "https://open.spotify.com/artist/3Z65vDspGDjgs9MZzSrEOI",
    },
    {
      service: "apple-music",
      label: "Apple Music",
      url: "https://music.apple.com/us/artist/animal-future/1787816020",
    },
    {
      service: "amazon-music",
      label: "Amazon Music",
      url: "https://music.amazon.com/artists/B092X9HWDY/animal-future",
    },
    { service: "youtube", label: "YouTube", url: "https://www.youtube.com/@animalfuture" },
    { service: "bandcamp", label: "Bandcamp", url: "https://animalfuture.bandcamp.com/" },
  ],
  liveDatesUrl: "https://www.bandsintown.com/a/15532000-animal-future",
  standoutTrack: {
    title: "Get to You",
    url: "https://open.spotify.com/track/2WKznD3Xx28IGcqwEjytWS",
    streamsLabel: "14k Spotify Listens",
  },
  pressContactEmail: "press@s-nc.org",
  photographyCredits: "Hayley Herriges · Ariana Cord",
  // pressQuotes: WITHDRAWN 2026-09-02 — the FoCoMA "quote" derives from the
  // band's own bio (Spotify carries the original close; FoCoMA runs an edited
  // variant). Band-authored copy does not attribute as outlet praise. Slot
  // stays empty until REAL press lands (Westword, radio support, etc.).
  pressQuotes: [],

  bookingContactEmail: "booking@s-nc.org",
  location: null,
  photos: [],
  highlights: [
    {
      eyebrow: "Out now",
      title: "This Hell",
      description:
        "Out Sep 17, 2026 — second single from Survived By.",
    },
    {
      eyebrow: "Standout track",
      title: "Get to You",
      metric: "14k Spotify Listens",
      url: "https://open.spotify.com/track/2WKznD3Xx28IGcqwEjytWS",
    },
    {
      eyebrow: "Next single",
      title: "It’s a Scam",
      description: "Out Oct 29, 2026 — third single from Survived By.",
    },
  ],
  releases: [
    {
      slug: "the-illusionist",
      title: "The Illusionist",
      catalogNumber: "SNCR-001",
      releaseDate: "2026-08-06",
      format: "digital single",
      genre: "Punk / alt-rock",
      isrc: "QT6FJ2619285",
      upc: "882204181149",
      duration: "1:19",
      personnel: [
        "LeAnna Warren (vocals, electric guitar)",
        "Charles Tyrie (drums)",
        "Jarod Ford (bass)",
        "Connor Mandli (electric guitar)",
      ],
      writtenBy: "Warren / Tyrie / Ford",
      producedBy: "Kevin Cook & Doug Wooldridge",
      mixedMasteredBy: "Doug Wooldridge @ S/NC Studio",
      copyrightLine: "℗ 2026 S/NC Records · © 2026 Warren, Tyrie, Ford",
      publisherLine: "S/NC Publishing",
      label: "S/NC Records",
      fcc: "clean",
      artKey: null,
      lyricPulls: [],
      photos: [],
    },
    {
      slug: "this-hell",
      title: "This Hell",
      catalogNumber: null,
      releaseDate: "2026-09-17",
      format: "digital single",
      genre: "Alternative / Indie / Rock",
      isrc: "QT6HP2698604",
      upc: "701546909511",
      duration: null,
      personnel: [
        "LeAnna Warren (vocals & guitar)",
        "Charles Tyrie (drums)",
        "Jarod Ford (bass)",
        "Connor Mandli (guitar)",
      ],
      writtenBy: "LeAnna Warren (lyrics & music) · Charles Tyrie (music) · Jarod Ford (music) · Connor Mandli (music)",
      producedBy: "Kevin Cook & Doug Wooldridge",
      mixedMasteredBy: "Doug Wooldridge @ S/NC Studio",
      copyrightLine: "℗ 2026 S/NC Records · © 2026 Warren, Tyrie, Ford, Mandli",
      publisherLine: "S/NC Publishing",
      label: "S/NC Records",
      fcc: "clean",
      // No album art on the single EPK per operator (2026-09-02) — artKey stays
      // null; hero is the long-exposure ShowAbstract1 (photos[0]).
      artKey: null,
      story:
        "Or have we? This indie alternative track rides heavy, resonant bass with powerful vocals that journey between angsty grit and aching tenderness. “This Hell” conveys the turmoil of a mind that feels lost and small in an ever expanding universe. Prepare to unlock layers of introspection and lean into the emotional madness of being human. This song will be featured on Animal Future’s debut album “Survived By” in 2027, and releases on streaming platforms September 17, 2026.",
      lyricPulls: [
        "It’s a wonder we haven’t all gone insane",
      ],
      photos: [
        { key: "creators/375328a0-b99f-4961-80c5-65f8140cf35b/press/this-hell-hero-v01.jpg", alt: "Guitarist dissolving into pink stage-light trails during a long-exposure live shot", credit: "Hayley Herriges" },
        { key: "creators/375328a0-b99f-4961-80c5-65f8140cf35b/press/this-hell-body9-v01.jpg", alt: "LeAnna Warren mid-performance, crimson-tinted monochrome", credit: "Mark Brady" },
      ],
      preSaveUrl: "https://distrokid.com/hyperfollow/animalfuture1/this-hell?ref=release",
    },
    {
      slug: "its-a-scam",
      title: "It’s a Scam",
      catalogNumber: "SNCR-003",
      releaseDate: "2026-10-29",
      format: "digital single",
      genre: "Alternative / indie rock",
      // ISRC/UPC pending DistroKid issuance (cycle-3 brief, 2026-10-02) —
      // null for the Tier-1 render; re-run the seed+fetch once issued.
      isrc: null,
      upc: null,
      duration: "3:22",
      personnel: [
        "LeAnna Warren (vocals, electric guitar)",
        "Charles Tyrie (drums)",
        "Jarod Ford (bass)",
        "Connor Mandli (electric guitar)",
      ],
      writtenBy: "LeAnna Warren (lyrics & music) · Charles Tyrie (music) · Jarod Ford (music) · Connor Mandli (music)",
      producedBy: "Kevin Cook & Doug Wooldridge",
      mixedMasteredBy: "Doug Wooldridge @ S/NC Studio",
      copyrightLine: "℗ 2026 S/NC Records · © 2026 Warren, Tyrie, Ford, Mandli",
      publisherLine: "S/NC Publishing",
      label: "S/NC Records",
      fcc: "clean",
      // Cycle-2 operator precedent stands for v1: no album art on the single
      // EPK (artKey null — hero photo carries the page). The cycle-3 manifest
      // proposed af-s02-art-v01 as release face, but the cover row (+~94px)
      // tips the half-letter fit against 4 lyric pulls; operator picks at
      // review (face + drop theme-line pull fits with ~0px slack; face +
      // 4 pulls does not).
      artKey: null,
      story:
        "“It’s a Scam” is a late-night drive with only yourself for company, shameless brooding and the inner dialogue of trying to find light and comfort in the darkness. Shoegazing verses paint the scene with shimmering vibraphone and tender vocals, giving way to an undeniably catchy chorus straight from 90s alt rock radio. Directionless, lost, you’re left only with the final refrain: “You try”.\n\nThird single from the debut album “Survived By”, coming March 2027.",
      // Fit call (half-letter, measured via the reporting path): the pull
      // grid (+59px) does not fit alongside the story — this template ships
      // ONE large pull (like This Hell). Per the brief’s shape note, the
      // closer “doubles as the strongest lyric pull — the page can land on
      // it”: the refrain is the pull. The slash-hook lives in the H1/story;
      // the other pulls are available for a variant if the operator wants a
      // grid pass with a shortened story instead.
      lyricPulls: [
        // Display-copy decision (operator, 2026-10-02): display pulls use the
        // short form; canonical lyric filings keep the verbatim stylization.
        "You try",
      ],
      photos: [
        { key: "creators/375328a0-b99f-4961-80c5-65f8140cf35b/press/banner-v01.jpg", alt: "Animal Future reflected in a narrow vehicle side mirror", credit: "Hayley Herriges" },
        { key: "creators/375328a0-b99f-4961-80c5-65f8140cf35b/press/gallery-duo-show-v01.jpg", alt: "Jarod Ford and LeAnna Warren performing live", credit: "Ariana Cord" },
      ],
      // HyperFollow not live until ~Oct 22 (post Tier-1 window start) — the
      // linktree carries the QR/LISTEN destination until then (cycle-3 brief).
      preSaveUrl: "https://linktr.ee/animalfutureofficial",
    },
  ],
};

// Per operator 2026-09-02 (corrected): Hayley Herriges shot both non-Ariana
// shoots (mural/mirror session + solo LeAnna live); Ariana Cord shot exactly
// {LeAnnaVert1 rail, LeAnna1 member, LeAnnaJarodShow1 duo}. Daniel Melchior is
// on NONE of this set — the Spotify-profile credit does not apply here.
const PHOTOGRAPHER_PRIMARY = "Hayley Herriges";

const withPressImages = (creatorId: string): PressContent => {
  const key = (suffix: string) => `creators/${creatorId}/press/${suffix}`;
  // Square member crops: portrait sources render top-anchored by default;
  // explicit crop rects steer the 1:1 window (normalized, full width).
  const memberPhoto = (suffix: string, alt: string, crop?: { x: number; y: number; width: number; height: number }, credit?: string) =>
    ({ key: key(suffix), alt, ...(crop ? { crop } : {}), ...(credit ? { credit } : {}) });
  const cover = (suffix: string, alt: string) => ({ key: key(suffix), alt });
  return {
    ...ANIMAL_FUTURE_PRESS_CONTENT,
    banner: { key: key("banner-medium-v02.jpg"), alt: "Animal Future reflected together in a vehicle side mirror", credit: PHOTOGRAPHER_PRIMARY },
    aboutPhoto: { key: key("about-v01.jpg"), alt: "LeAnna Warren mid-vocal at a live show", credit: "Ariana Cord" },
    members: ANIMAL_FUTURE_PRESS_CONTENT.members.map((member) => ({
      ...member,
      // All three per operator round 2/3: heads were being cut — window
      // moves UP. Connor top-anchored y=0; LeAnna/Charles y=0.05 (small
      // forehead room). Jarod: default (fine).
      photo: member.name === "LeAnna Warren"
        ? memberPhoto("member-leanna-v08.jpg", "LeAnna Warren portrait")
        : member.name === "Charles Tyrie"
          ? memberPhoto("member-charles-v03.jpg", "Charles Tyrie portrait")
          : member.name === "Jarod Ford"
            ? memberPhoto("member-jarod-v03.jpg", "Jarod Ford portrait", undefined)
            : memberPhoto("member-connor-v03.jpg", "Connor Mandli portrait"),
    })),
    highlights: ANIMAL_FUTURE_PRESS_CONTENT.highlights.map((highlight) => ({
      ...highlight,
      coverArt: highlight.title === "This Hell"
        ? cover("album-back-cover-v01.jpg", "This Hell single artwork (album back cover)")
        : highlight.title === "Get to You"
          ? cover("cover-get-to-you-v01.jpg", "Get to You single artwork")
          : highlight.title === "It’s a Scam"
            ? cover("af-s02-art-v01.jpg", "It’s a Scam single artwork (album cover art)")
            : highlight.coverArt,
    })),
    gallery: [
      { key: key("gallery-fullband-v01.jpg"), alt: "Animal Future together against a mural", credit: PHOTOGRAPHER_PRIMARY },
      { key: key("gallery-leanna-show-v01.jpg"), alt: "LeAnna Warren performing live", credit: "Hayley Herriges" },
      { key: key("gallery-jarod-connor-v01.jpg"), alt: "Jarod Ford jumping over Connor Mandli", credit: PHOTOGRAPHER_PRIMARY },
      { key: key("gallery-duo-show-v01.jpg"), alt: "Jarod Ford and LeAnna Warren performing live", credit: "Hayley Herriges" },
    ],
  };
};

try {
  const [existingProfile] = await db
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.handle, "animalfuture"))
    .limit(1);

  let creatorId = existingProfile?.id;
  let createdLocalProfile = false;

  if (!creatorId) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        "Error: Animal Future creator (handle: animalfuture) does not exist in production.",
      );
      process.exitCode = 1;
    } else {
      creatorId = randomUUID();
      await db.insert(creatorProfiles).values({
        id: creatorId,
        displayName: "Animal Future",
        handle: "animalfuture",
        status: "active",
        socialLinks: [],
      });
      createdLocalProfile = true;
    }
  }

  if (creatorId) {
    // Mirror the creator's socialLinks (content data; the press templates
    // derive the IG handle from the URL). Idempotent: no-op when already set.
    await db
      .update(creatorProfiles)
      .set({
        socialLinks: [
          { url: "https://www.instagram.com/animalfuturemusic/", platform: "instagram" },
        ],
      })
      .where(eq(creatorProfiles.id, creatorId));

    const withImages = withPressImages(creatorId);
    // artKey injection REMOVED 2026-09-02: operator dropped album art from
    // the single EPK — the this-hell row's artKey:null is now authoritative
    // (the old force-inject was overriding it every seed run).
    const draftResult = await upsertPressConfig(creatorId, {
      ...withImages,
    });
    if (!draftResult.ok) {
      console.error(`Error: ${draftResult.error.message}`);
      process.exitCode = 1;
    } else {
      const result = await publishPressConfig(creatorId);
      if (!result.ok) {
        console.error(`Error: ${result.error.message}`);
        process.exitCode = 1;
      } else {
        console.log(
          `${createdLocalProfile ? "Created local Animal Future profile and seeded" : "Seeded"} press config for animalfuture (${creatorId}).`,
        );
      }
    }
  }
} catch (error) {
  console.error("Error seeding Animal Future press config:", error);
  process.exitCode = 1;
} finally {
  await sql.end();
}
