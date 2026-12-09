import { z } from "zod";

// ── Validation Constants ──

/** Matches rtmp:// or rtmps:// URLs with at least a host component after the scheme. */
export const RTMP_URL_REGEX = /^rtmps?:\/\/.+/;

const ALLOWED_RTMP_PORTS = new Set(["", "1935", "443"]);
const BUILT_IN_SIMULCAST_DOMAINS = {
  twitch: ["twitch.tv"],
  youtube: ["youtube.com"],
} as const;

/** Refusal reasons, shared by the request schemas and the API service so a caller reads the same reason at either boundary. */
export const SIMULCAST_URL_MESSAGES = {
  publicHost: "RTMP destination must use a public host and port 1935 or 443",
  ingestDomain: "Built-in simulcast platforms must use their approved RTMP ingest domain",
} as const;

// ── Address Classification ──

const IPV4_LABEL = /(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])/;

/** The one IPv4 spelling read as an address: four decimal labels without leading zeros. */
const CANONICAL_IPV4 = new RegExp(`^${IPV4_LABEL.source}(?:\\.${IPV4_LABEL.source}){3}$`);

/** A label an address parser reads as a number: decimal, `0x` hex or leading-`0` octal. */
const IPV4_NUMBER_LABEL = /^(?:0[xX][0-9a-fA-F]+|[0-9]+)$/;

/** IPv4 blocks that are not ordinary public unicast, per the IANA IPv4 Special-Purpose Address Registry. */
const NON_PUBLIC_IPV4_BLOCKS: ReadonlyArray<readonly [base: string, prefix: number]> = [
  ["0.0.0.0", 8], // "This network"
  ["10.0.0.0", 8], // Private
  ["100.64.0.0", 10], // Shared address space (carrier-grade NAT)
  ["127.0.0.0", 8], // Loopback
  ["169.254.0.0", 16], // Link-local
  ["172.16.0.0", 12], // Private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // Documentation
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // Private
  ["198.18.0.0", 15], // Benchmarking
  ["198.51.100.0", 24], // Documentation
  ["203.0.113.0", 24], // Documentation
  ["224.0.0.0", 4], // Multicast
  ["240.0.0.0", 4], // Reserved, including the broadcast address
];

const ipv4ToNumber = (canonical: string): number => {
  const [a = 0, b = 0, c = 0, d = 0] = canonical.split(".").map(Number);
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
};

const NON_PUBLIC_IPV4 = NON_PUBLIC_IPV4_BLOCKS.map(([base, prefix]) => ({
  base: ipv4ToNumber(base),
  prefix,
}));

const isPublicIpv4 = (canonical: string): boolean => {
  const value = ipv4ToNumber(canonical);
  return !NON_PUBLIC_IPV4.some(
    ({ base, prefix }) => value >>> (32 - prefix) === base >>> (32 - prefix),
  );
};

/** Parses an IPv6 address into its eight 16-bit groups, or null when it is not a well-formed literal. */
const parseIpv6Groups = (address: string): number[] | null => {
  if (!address.includes(":")) return null;

  // An embedded IPv4 tail (`::ffff:192.0.2.1`) supplies the last two groups.
  const embedded = /^(.*:)((?:\d{1,3}\.){3}\d{1,3})$/.exec(address);
  const tail: number[] = [];
  let body = address;
  if (embedded) {
    const [, lead, dotted] = embedded;
    if (lead === undefined || dotted === undefined || !CANONICAL_IPV4.test(dotted)) return null;
    const value = ipv4ToNumber(dotted);
    tail.push(value >>> 16, value & 0xffff);
    body = lead; // keeps its trailing ":" so the groups before it split cleanly
  }

  const halves = body.split("::");
  if (halves.length > 2) return null;
  if (embedded) {
    const last = halves.length - 1;
    halves[last] = (halves[last] ?? "").slice(0, -1);
  }
  const toGroups = (half: string): number[] | null => {
    const groups: number[] = [];
    for (const label of half === "" ? [] : half.split(":")) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(label)) return null;
      groups.push(Number.parseInt(label, 16));
    }
    return groups;
  };
  const head = toGroups(halves[0] ?? "");
  const rest = halves.length === 2 ? toGroups(halves[1] ?? "") : [];
  if (head === null || rest === null) return null;

  const zeroGroups = 8 - head.length - rest.length - tail.length;
  // "::" stands for at least one zero group; without it every group is stated.
  if (halves.length === 2 ? zeroGroups < 1 : zeroGroups !== 0) return null;
  return [...head, ...new Array<number>(zeroGroups).fill(0), ...rest, ...tail];
};

/** Ordinary global unicast is 2000::/3, minus the IANA special-purpose blocks inside it. */
const isPublicIpv6 = (groups: readonly number[]): boolean => {
  const [first = 0, second = 0] = groups;
  // Also drops loopback, the unspecified address, IPv4-mapped and IPv4-compatible
  // forms, NAT64, unique-local, link-local and multicast.
  if ((first & 0xe000) !== 0x2000) return false;
  return !(
    (first === 0x2001 && second <= 0x01ff) || // IETF protocol assignments, Teredo, benchmarking, ORCHID
    (first === 0x2001 && second === 0x0db8) || // Documentation
    first === 0x2002 || // 6to4
    (first === 0x3fff && (second & 0xf000) === 0) || // Documentation
    first === 0x5f00 // Segment routing SIDs
  );
};

/**
 * True when `address` is a canonical IPv4 or IPv6 address that is ordinary public
 * unicast: outside every private, loopback, link-local, shared, translated and
 * reserved block, so a connection to it leaves the local network.
 *
 * Names and non-canonical spellings (`127.1`, `0177.0.0.1`) are refused. Resolvers
 * disagree about how they read those spellings, so a host is never handed to the
 * resolver to find out what it means.
 */
export const isPublicIpAddress = (address: string): boolean => {
  if (CANONICAL_IPV4.test(address)) return isPublicIpv4(address);
  const groups = parseIpv6Groups(address);
  return groups !== null && isPublicIpv6(groups);
};

const normalizeHost = (host: string): string =>
  host.toLowerCase().replace(/^\[/, "").replace(/\]$/, "").replace(/\.$/, "");

const isInternalHostname = (host: string): boolean =>
  host === "localhost" ||
  host.endsWith(".localhost") ||
  host.endsWith(".local") ||
  host.endsWith(".internal") ||
  (!host.includes(".") && !host.includes(":"));

/** True when an address parser reads `host` as an IPv4 address rather than as a name. */
const readsAsIpv4Address = (host: string): boolean =>
  IPV4_NUMBER_LABEL.test(host.slice(host.lastIndexOf(".") + 1));

/**
 * True when `host` (normalized) cannot be an internal address by spelling: an address
 * literal must be canonical and public, and a name must not be internal by shape.
 * A name that passes can still lead to a private address; the API resolves it when a
 * destination is saved.
 */
const isAllowedHost = (host: string): boolean => {
  if (host.includes(":") || readsAsIpv4Address(host)) return isPublicIpAddress(host);
  return !isInternalHostname(host);
};

const isHostInDomain = (host: string, domain: string): boolean =>
  host === domain || host.endsWith(`.${domain}`);

/**
 * Syntactic half of the simulcast address guard: true when `rawUrl` is an RTMP(S) URL
 * on its default port, 1935 or 443, whose host passes `isAllowedHost` and, for a
 * built-in `platform`, lies on that platform's ingest domain.
 *
 * Hosts are classified by their spelling only. Names are resolved separately when a
 * destination is saved, because the resolver — not this function — decides which
 * address a name reaches.
 */
export const isAllowedSimulcastRtmpUrl = (
  rawUrl: string,
  platform?: SimulcastPlatform,
): boolean => {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.protocol !== "rtmp:" && url.protocol !== "rtmps:") return false;
  if (!ALLOWED_RTMP_PORTS.has(url.port)) return false;

  const host = normalizeHost(url.hostname);
  if (!host || !isAllowedHost(host)) return false;

  const allowedDomains =
    platform === "twitch" || platform === "youtube"
      ? BUILT_IN_SIMULCAST_DOMAINS[platform]
      : undefined;
  if (allowedDomains && !allowedDomains.some((domain) => isHostInDomain(host, domain))) {
    return false;
  }

  return true;
};

// ── Platform Registry ──

/**
 * Supported simulcast targets and their RTMP ingest prefixes.
 *
 * A `null` `rtmpPrefix` (e.g. `custom`) means no built-in endpoint — the user
 * supplies the full RTMP URL.
 */
export const SIMULCAST_PLATFORMS = {
  twitch: { label: "Twitch", rtmpPrefix: "rtmp://live.twitch.tv/app" },
  youtube: { label: "YouTube", rtmpPrefix: "rtmp://a.rtmp.youtube.com/live2" },
  custom: { label: "Custom", rtmpPrefix: null },
} as const satisfies Record<string, { label: string; rtmpPrefix: string | null }>;

export type SimulcastPlatform = keyof typeof SIMULCAST_PLATFORMS;

export const SIMULCAST_PLATFORM_KEYS = Object.keys(SIMULCAST_PLATFORMS) as [
  SimulcastPlatform,
  ...SimulcastPlatform[],
];

/** Narrows an arbitrary value, such as a persisted `platform` column, to a registered platform. */
export const isSimulcastPlatform = (value: unknown): value is SimulcastPlatform =>
  (SIMULCAST_PLATFORM_KEYS as readonly unknown[]).includes(value);

/** Maximum simulcast destinations a single creator can configure. */
export const MAX_CREATOR_SIMULCAST_DESTINATIONS = 5;

/**
 * Search parameter the streaming-connect callbacks put on the creator's streaming page when the
 * destination was not auto-created. Its value is the `SimulcastPlatform` that was connected.
 * The API redirect and the page's search validation both read this name, so they cannot drift.
 */
export const DESTINATION_NOT_CREATED_SEARCH_PARAM = "destinationNotCreated" as const;

// ── API Schemas ──

export const SimulcastDestinationSchema = z.object({
  id: z.string(),
  platform: z.enum(SIMULCAST_PLATFORM_KEYS),
  label: z.string(),
  rtmpUrl: z.string(),
  streamKeyPrefix: z.string(),
  isActive: z.boolean(),
  creatorId: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type SimulcastDestination = z.infer<typeof SimulcastDestinationSchema>;

export const SimulcastDestinationListResponseSchema = z.object({
  destinations: z.array(SimulcastDestinationSchema),
});

export type SimulcastDestinationListResponse = z.infer<
  typeof SimulcastDestinationListResponseSchema
>;

const SimulcastRtmpUrlSchema = z
  .string()
  .url()
  .regex(RTMP_URL_REGEX, "Must be an rtmp:// or rtmps:// URL")
  .refine((url) => isAllowedSimulcastRtmpUrl(url), {
    message: SIMULCAST_URL_MESSAGES.publicHost,
  });

export const CreateSimulcastDestinationSchema = z
  .object({
    platform: z.enum(SIMULCAST_PLATFORM_KEYS),
    label: z.string().min(1).max(100),
    rtmpUrl: SimulcastRtmpUrlSchema,
    streamKey: z.string().min(1).max(500),
  })
  .superRefine((value, ctx) => {
    if (!isAllowedSimulcastRtmpUrl(value.rtmpUrl, value.platform)) {
      ctx.addIssue({
        code: "custom",
        path: ["rtmpUrl"],
        message: SIMULCAST_URL_MESSAGES.ingestDomain,
      });
    }
  });

export type CreateSimulcastDestination = z.infer<typeof CreateSimulcastDestinationSchema>;

export const UpdateSimulcastDestinationSchema = z
  .object({
    platform: z.enum(SIMULCAST_PLATFORM_KEYS).optional(),
    label: z.string().min(1).max(100).optional(),
    rtmpUrl: SimulcastRtmpUrlSchema.optional(),
    streamKey: z.string().min(1).max(500).optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.rtmpUrl !== undefined &&
      value.platform !== undefined &&
      !isAllowedSimulcastRtmpUrl(value.rtmpUrl, value.platform)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["rtmpUrl"],
        message: SIMULCAST_URL_MESSAGES.ingestDomain,
      });
    }
  });

export type UpdateSimulcastDestination = z.infer<typeof UpdateSimulcastDestinationSchema>;
