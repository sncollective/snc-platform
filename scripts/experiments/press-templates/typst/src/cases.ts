import type { ProbeCase, ProbeStatus } from "./types.ts";

const base = {
  fixture: "Synthetic press one-sheet",
  name: "Northline Signal",
  deck: "A fictional source-bound layout fixture.",
  font: "Liberation Sans",
  image: "hero.svg",
} as const;

const narrowBody = "i ".repeat(300);
const wideBody = "W ".repeat(300);

export const probeCases: ProbeCase[] = [
  {
    id: "normal",
    content: {
      ...base,
      body: "This synthetic paragraph exists only to exercise a bounded press-shaped layout. It describes no real campaign, person, release, or product. The fixture keeps its content intentionally plain so the observation remains about measured layout and resource handling.",
    },
    expected: "fit",
    note: "ordinary synthetic press-shaped content",
  },
  {
    id: "wrap-narrow",
    content: { ...base, name: "Equal-length wrap probe", body: narrowBody },
    expected: "fit",
    note: "600-character narrow glyph body; compare measured height with wrap-wide",
  },
  {
    id: "wrap-wide",
    content: { ...base, name: "Equal-length wrap probe", body: wideBody },
    expected: "fit",
    note: "600-character wide glyph body; same character count, different wrapping",
  },
  {
    id: "overflow",
    content: {
      ...base,
      name: "Overflow probe",
      body: "Wide synthetic overflow text. ".repeat(320),
    },
    expected: "overflow",
    note: "deliberately exceeds the measured 720pt content region",
  },
  {
    id: "missing-font",
    content: {
      ...base,
      name: "Missing font probe",
      font: "SNC Fixture Font Does Not Exist",
      body: "This case should surface missing-font diagnostics rather than silently treating a PDF as proof of a valid font resolution.",
    },
    expected: "diagnostic",
    note: "font fallback is disabled in the template",
  },
  {
    id: "missing-image",
    content: {
      ...base,
      name: "Missing image probe",
      image: "missing-hero.svg",
      body: "This case should surface the missing image diagnostic and must not be reported as a successful fit.",
    },
    expected: "diagnostic",
    note: "the selected image path is intentionally absent",
  },
];

export function getProbeCase(id: string): ProbeCase {
  const fixture = probeCases.find((candidate) => candidate.id === id);
  if (!fixture) throw new Error(`Unknown probe case: ${id}`);
  return fixture;
}

export function assertProbeCase(value: unknown): asserts value is ProbeCase {
  if (!value || typeof value !== "object") throw new Error("Probe case must be an object");
  const candidate = value as Partial<ProbeCase>;
  if (!candidate.id || typeof candidate.id !== "string") throw new Error("Probe case id is required");
  if (!candidate.content || typeof candidate.content !== "object" || Array.isArray(candidate.content)) {
    throw new Error(`Probe case ${candidate.id} content must be an object`);
  }
  const statuses: ProbeStatus[] = ["fit", "overflow", "diagnostic", "timeout", "failed"];
  if (!candidate.expected || !statuses.includes(candidate.expected)) {
    throw new Error(`Probe case ${candidate.id} has an invalid expected status`);
  }
}

export function sameCharacterCount(left: ProbeCase, right: ProbeCase): boolean {
  return String(left.content.body ?? "").length === String(right.content.body ?? "").length;
}
