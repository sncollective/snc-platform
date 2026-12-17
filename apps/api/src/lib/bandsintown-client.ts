import {
  BANDSINTOWN_MAX_EVENTS_PER_CREATOR,
  AppError,
  ValidationError,
  err,
  isValidLocalDatetime,
  ok,
} from "@snc/shared";
import type { Result } from "@snc/shared";

// ── Constants ──

/** The only origin outbound Bandsintown requests may target. */
export const BANDSINTOWN_API_ORIGIN = "https://rest.bandsintown.com";

/** Hosts an `artistUrl` or `eventUrl` may point at. Everything else is dropped, never fetched or rendered. */
const ALLOWED_BANDSINTOWN_HOSTS: ReadonlySet<string> = new Set([
  "bandsintown.com",
  "www.bandsintown.com",
  "m.bandsintown.com",
]);
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_URL_LENGTH = 2048;
const MAX_ARTIST_NAME_LENGTH = 200;

// Column caps. Upstream fields are truncated to them, never rejected, so one long
// biography cannot fail a whole sync.
const TITLE_MAX = 200;
const DESCRIPTION_MAX = 2000;
const VENUE_NAME_MAX = 200;
const VENUE_PART_MAX = 100;
const VENUE_TYPE_MAX = 50;
const OFFER_STATUS_MAX = 50;
const LINEUP_MAX_ENTRIES = 30;
const LINEUP_ENTRY_MAX = 100;

const ARTIST_URL_PATH_RE = /^\/a\/(\d+)(?:-[^/]*)?\/?$/;
const NUMERIC_ARTIST_ID_RE = /^id_(\d{1,20})$/;
const CONTROL_CHARACTER_RE = /[\u0000-\u001F\u007F]/;

const INVALID_INPUT_MESSAGE =
  "Enter a Bandsintown artist URL (https://www.bandsintown.com/a/...), an id_<number>, or the artist name";

// ── Public Types ──

/** Closed set of reasons an upstream request can fail. Logged and stored as this code only. */
export type BandsintownClientErrorCode =
  | "artist_not_found"
  | "invalid_credentials"
  | "rate_limited"
  | "timeout"
  | "redirect_refused"
  | "upstream_error"
  | "invalid_response";

/** An upstream Bandsintown failure. The message is fixed copy and never contains the URL or `app_id`. */
export class BandsintownClientError extends AppError {
  declare readonly code: BandsintownClientErrorCode;

  constructor(code: BandsintownClientErrorCode, message: string) {
    super(code, message, 502);
  }
}

/** Canonical artist metadata as the save flow needs it to resolve the identifier. */
export interface BandsintownArtist {
  /** The numeric artist id as a digit string, or null when Bandsintown returned none. */
  readonly id: string | null;
  readonly name: string;
  /** `https:` Bandsintown artist page, or null when upstream supplied none on an allowed host. */
  readonly url: string | null;
}

/** One upcoming show, sanitized and truncated to what the cache columns accept. */
export interface BandsintownClientEvent {
  readonly externalId: string;
  readonly title: string;
  readonly description: string;
  readonly localDatetime: string;
  readonly startsAt: Date;
  readonly venueName: string;
  readonly venueCity: string;
  readonly venueRegion: string;
  readonly venueCountry: string;
  readonly venueType: string;
  readonly eventUrl: string | null;
  readonly ticketUrl: string | null;
  readonly offerStatus: string | null;
  readonly lineup: readonly string[];
}

/** The two upstream reads the sync flow needs. Injectable so services and tests never hit the network. */
export interface BandsintownClient {
  getArtist(segment: string, appId: string): Promise<Result<BandsintownArtist, BandsintownClientError>>;
  getUpcomingEvents(
    segment: string,
    appId: string,
  ): Promise<Result<readonly BandsintownClientEvent[], BandsintownClientError>>;
}

/** A parsed artist input: the API path segment to look up and, for numeric artist URLs, the canonical page. */
export interface ParsedBandsintownArtistInput {
  readonly segment: string;
  readonly canonicalArtistUrl: string | null;
}

// ── Private Helpers ──

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const clientError = (code: BandsintownClientErrorCode, message: string): BandsintownClientError =>
  new BandsintownClientError(code, message);

const invalidResponse = (message: string): BandsintownClientError =>
  clientError("invalid_response", message);

const truncate = (value: string, max: number): string => value.trim().slice(0, max);

const textField = (value: unknown, max: number): string =>
  typeof value === "string" ? truncate(value, max) : "";

/** The id of an upstream object as a string; upstream sends numbers for some ids. */
const idString = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim().length > 0) return value.trim();
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  return null;
};

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

/** Parse a string as a URL, or null when it is not one. */
const parseUrl = (raw: unknown): URL | null => {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
};

/** Normalize an allowed URL, refusing embedded credentials, or null when it is not allowed. */
const allowUrl = (raw: unknown, protocols: readonly string[], hosts?: ReadonlySet<string>): string | null => {
  const url = parseUrl(raw);
  if (url === null || !protocols.includes(url.protocol)) return null;
  if (hosts !== undefined && !hosts.has(url.hostname)) return null;
  if (url.username !== "" || url.password !== "") return null;
  return url.href;
};

/** The timed-out signal's rejection, whatever class the runtime wraps it in. */
const isTimeoutError = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "name" in error && error.name === "TimeoutError";

/**
 * Map a thrown transport error to a client code without reading its message: the message of a
 * failed `fetch` quotes the full request URL, `app_id` included.
 */
const transportError = (error: unknown): BandsintownClientError =>
  isTimeoutError(error)
    ? clientError("timeout", "Bandsintown did not respond in time")
    : clientError("upstream_error", "Could not reach Bandsintown");

const classifyStatus = (status: number): BandsintownClientErrorCode => {
  if (status === 404) return "artist_not_found";
  if (status === 400 || status === 401 || status === 403) return "invalid_credentials";
  if (status === 429) return "rate_limited";
  return "upstream_error";
};

/** Fixed, user-safe copy per failure code. Nothing here is derived from an upstream body or URL. */
export const BANDSINTOWN_CLIENT_ERROR_MESSAGES: Readonly<Record<BandsintownClientErrorCode, string>> = {
  artist_not_found: "Bandsintown does not know this artist",
  invalid_credentials: "Bandsintown rejected the API key",
  rate_limited: "Bandsintown is rate limiting requests; try again later",
  timeout: "Bandsintown did not respond in time",
  redirect_refused: "Bandsintown returned an unexpected redirect",
  upstream_error: "Bandsintown is unavailable",
  invalid_response: "Bandsintown returned an unexpected response",
};

/** Read a response body as JSON, refusing anything above the size cap. */
const readJsonBody = async (response: Response): Promise<unknown> => {
  const reader = response.body?.getReader();
  if (reader === undefined) return null;

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw invalidResponse("Bandsintown response exceeded the size limit");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof BandsintownClientError) throw error;
    throw transportError(error);
  }

  try {
    return JSON.parse(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8"));
  } catch {
    throw invalidResponse("Bandsintown returned a response that is not JSON");
  }
};

interface PickedOffer {
  readonly url: string | null;
  readonly status: string | null;
}

/**
 * The ticket link of an event: the available `Tickets` offer, else any available offer, else
 * the first offer. Offers whose URL is not `http:`/`https:` are skipped.
 */
const pickOffer = (offers: unknown): PickedOffer => {
  if (!Array.isArray(offers)) return { url: null, status: null };

  const candidates = offers
    .filter(isRecord)
    .map((offer) => ({
      type: textField(offer.type, OFFER_STATUS_MAX),
      status: textField(offer.status, OFFER_STATUS_MAX),
      url: allowUrl(offer.url, ["https:", "http:"]),
    }))
    .filter((offer): offer is { type: string; status: string; url: string } => offer.url !== null);

  const available = candidates.filter((offer) => offer.status === "available");
  const chosen = available.find((offer) => offer.type === "Tickets")
    ?? available[0]
    ?? candidates[0];
  return chosen ? { url: chosen.url, status: chosen.status || null } : { url: null, status: null };
};

/** Parse one upstream event, or null when it lacks an id, a venue name, or a valid local datetime. */
const lineupCap = (entries: readonly string[]): readonly string[] =>
  entries.slice(0, LINEUP_MAX_ENTRIES);

const parseEvent = (item: unknown): BandsintownClientEvent | null => {
  if (!isRecord(item)) return null;
  const externalId = idString(item.id);
  const venue = isRecord(item.venue) ? item.venue : {};
  const venueName = textField(venue.name, VENUE_NAME_MAX);
  const localDatetime = typeof item.datetime === "string" ? item.datetime : "";
  if (externalId === null || venueName === "" || !isValidLocalDatetime(localDatetime)) return null;

  const offer = pickOffer(item.offers);
  const lineup = Array.isArray(item.lineup)
    ? lineupCap(item.lineup.map((entry) => textField(entry, LINEUP_ENTRY_MAX)).filter((entry) => entry !== ""))
    : [];
  const artistTitle = textField(item.title, TITLE_MAX);

  return {
    externalId,
    title: artistTitle === "" ? venueName : artistTitle,
    description: textField(item.description, DESCRIPTION_MAX),
    localDatetime,
    startsAt: new Date(`${localDatetime}Z`),
    venueName,
    venueCity: textField(venue.city, VENUE_PART_MAX),
    venueRegion: textField(venue.region, VENUE_PART_MAX),
    venueCountry: textField(venue.country, VENUE_PART_MAX),
    venueType: textField(venue.type, VENUE_TYPE_MAX) || "Venue",
    eventUrl: allowUrl(item.url, ["https:"], ALLOWED_BANDSINTOWN_HOSTS),
    ticketUrl: offer.url,
    offerStatus: offer.status,
    lineup,
  };
};

// ── Public API ──

/** True when `raw` is an `https:` URL on a Bandsintown host, without embedded credentials. */
export const isAllowedBandsintownUrl = (raw: unknown): boolean =>
  allowUrl(raw, ["https:"], ALLOWED_BANDSINTOWN_HOSTS) !== null;

/** True when `raw` is an `http:` or `https:` URL, without embedded credentials. */
export const isAllowedHttpUrl = (raw: unknown): boolean =>
  allowUrl(raw, ["https:", "http:"]) !== null;

/**
 * Canonicalize a manager's artist input into the API path segment used for lookup.
 *
 * Accepts a Bandsintown artist URL (only on a Bandsintown host, and only an `/a/<digits>` page),
 * a literal `id_<digits>`, or a bare artist name. The name form rejects `/` and `..` so a
 * value can never be read as a path.
 *
 * @throws ValidationError for empty or control-character input, a non-Bandsintown URL, a
 * Bandsintown URL that is not an artist page, or an over-long or path-like name.
 */
export const parseBandsintownArtistInput = (raw: string): ParsedBandsintownArtistInput => {
  const input = raw.trim();
  if (input.length === 0 || CONTROL_CHARACTER_RE.test(input)) {
    throw new ValidationError(INVALID_INPUT_MESSAGE);
  }

  if (/^https?:\/\//i.test(input)) {
    let url: URL;
    try {
      url = new URL(input);
    } catch {
      throw new ValidationError("That Bandsintown artist URL is not a valid URL");
    }
    if (!ALLOWED_BANDSINTOWN_HOSTS.has(url.hostname)) {
      throw new ValidationError("Artist URL must be on bandsintown.com");
    }
    const digits = ARTIST_URL_PATH_RE.exec(url.pathname)?.[1];
    if (digits === undefined) {
      throw new ValidationError(INVALID_INPUT_MESSAGE);
    }
    return {
      segment: `id_${digits}`,
      canonicalArtistUrl: `https://www.bandsintown.com/a/${digits}`,
    };
  }

  const numericId = NUMERIC_ARTIST_ID_RE.exec(input)?.[1];
  if (numericId !== undefined) {
    return {
      segment: input,
      canonicalArtistUrl: `https://www.bandsintown.com/a/${numericId}`,
    };
  }

  if (input.length > MAX_ARTIST_NAME_LENGTH) {
    throw new ValidationError(`Artist name must be at most ${MAX_ARTIST_NAME_LENGTH} characters`);
  }
  if (input.includes("/") || input.includes("..")) {
    throw new ValidationError("Artist name must not contain '/' or '..'; use the Bandsintown artist URL instead");
  }
  return { segment: input, canonicalArtistUrl: null };
};

/**
 * Reduce the upstream events payload to the valid subset, deduplicated by event id, sorted by
 * local datetime then id, and capped. An empty array is a valid "no upcoming shows" answer.
 *
 * Returns `invalid_response` when the payload is not an array, or when a non-empty array
 * yielded nothing valid, so a breaking upstream change never reads as "no shows".
 */
export const sanitizeBandsintownEvents = (
  raw: unknown,
): Result<readonly BandsintownClientEvent[], BandsintownClientError> => {
  if (!Array.isArray(raw)) {
    return err(invalidResponse("Bandsintown returned events in an unexpected shape"));
  }

  const valid: BandsintownClientEvent[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const parsed = parseEvent(item);
    if (parsed === null || seen.has(parsed.externalId)) continue;
    seen.add(parsed.externalId);
    valid.push(parsed);
  }

  if (raw.length > 0 && valid.length === 0) {
    return err(invalidResponse("Bandsintown returned events in an unexpected shape"));
  }

  valid.sort((left, right) =>
    compareText(left.localDatetime, right.localDatetime) || compareText(left.externalId, right.externalId));
  return ok(valid.slice(0, BANDSINTOWN_MAX_EVENTS_PER_CREATOR));
};

/** Parse the upstream artist payload, dropping an artist page URL that is not on a Bandsintown host. */
export const parseBandsintownArtist = (
  raw: unknown,
): Result<BandsintownArtist, BandsintownClientError> => {
  if (!isRecord(raw)) {
    return err(invalidResponse("Bandsintown returned the artist in an unexpected shape"));
  }
  const id = typeof raw.id === "number" && Number.isSafeInteger(raw.id) && raw.id >= 0
    ? String(raw.id)
    : typeof raw.id === "string" && /^\d{1,20}$/.test(raw.id) ? raw.id : null;
  const name = textField(raw.name, MAX_ARTIST_NAME_LENGTH);
  if (id === null && name === "") {
    return err(invalidResponse("Bandsintown returned the artist in an unexpected shape"));
  }
  return ok({
    id,
    name,
    url: allowUrl(raw.url, ["https:"], ALLOWED_BANDSINTOWN_HOSTS),
  });
};

/**
 * Build a Bandsintown client over an injectable `fetch`. When `fetchImpl` is omitted the global
 * `fetch` is read on every request, so the pinned origin, `redirect: "manual"` and the request
 * timeout are the only way out for a call.
 */
export const createBandsintownClient = (fetchImpl?: typeof fetch): BandsintownClient => {
  const send = async (path: string, appId: string, query: Record<string, string>): Promise<Response> => {
    // Built from the pinned origin, so no input can move the request to another host.
    const url = new URL(path, BANDSINTOWN_API_ORIGIN);
    url.searchParams.set("app_id", appId);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
    try {
      return await (fetchImpl ?? fetch)(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw transportError(error);
    }
  };

  const getJson = async (path: string, appId: string, query: Record<string, string>): Promise<unknown> => {
    const response = await send(path, appId, query);
    if (response.status >= 300 && response.status < 400) {
      // Refused rather than followed: a redirect would carry `app_id` to another origin.
      await response.body?.cancel();
      throw clientError("redirect_refused", BANDSINTOWN_CLIENT_ERROR_MESSAGES.redirect_refused);
    }
    if (!response.ok) {
      await response.body?.cancel();
      const code = classifyStatus(response.status);
      throw clientError(code, BANDSINTOWN_CLIENT_ERROR_MESSAGES[code]);
    }
    return readJsonBody(response);
  };

  const segmentPath = (segment: string, suffix = ""): string =>
    `/artists/${encodeURIComponent(segment)}${suffix}`;

  return {
    async getArtist(segment, appId) {
      try {
        return parseBandsintownArtist(await getJson(segmentPath(segment), appId, {}));
      } catch (error) {
        if (error instanceof BandsintownClientError) return err(error);
        throw error;
      }
    },
    async getUpcomingEvents(segment, appId) {
      try {
        return sanitizeBandsintownEvents(await getJson(segmentPath(segment, "/events"), appId, { date: "upcoming" }));
      } catch (error) {
        if (error instanceof BandsintownClientError) return err(error);
        throw error;
      }
    },
  };
};

let defaultClient: BandsintownClient | undefined;

/** The process-wide client. Resolved lazily so importing this module performs no network setup. */
export const getDefaultBandsintownClient = (): BandsintownClient =>
  (defaultClient ??= createBandsintownClient());
