// Shared with client code: no Node imports.

export const STATUSES = [
  "Wishlist",
  "Applied",
  "OA",
  "Interviewing",
  "Team matching",
  "Waitlisted",
  "Offer",
  "Accepted",
  "Rejected",
  "Withdrawn",
  "Ghosted",
] as const;

export type Status = (typeof STATUSES)[number];

/** Still in play. */
export const ACTIVE_STATUSES: readonly Status[] = [
  "Applied",
  "OA",
  "Interviewing",
  "Team matching",
  "Waitlisted",
  "Offer",
];

/** Pipeline order; terminal statuses have none. */
export const STAGE_RANK: Partial<Record<Status, number>> = {
  Wishlist: 0,
  Applied: 1,
  OA: 2,
  Interviewing: 3,
  "Team matching": 4,
  Waitlisted: 4,
  Offer: 5,
  Accepted: 6,
};

/** Statuses that mean the company replied. */
export const RESPONSE_STATUSES: readonly Status[] = [
  "OA",
  "Interviewing",
  "Team matching",
  "Waitlisted",
  "Offer",
  "Accepted",
  "Rejected",
];

export type Tone = "neutral" | "info" | "progress" | "good" | "bad" | "muted";

export const STATUS_TONE: Record<Status, Tone> = {
  Wishlist: "neutral",
  Applied: "info",
  OA: "progress",
  Interviewing: "progress",
  "Team matching": "progress",
  Waitlisted: "progress",
  Offer: "good",
  Accepted: "good",
  Rejected: "bad",
  Withdrawn: "muted",
  Ghosted: "muted",
};

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Maps loose spreadsheet values to a status. */
export function normalizeStatus(raw: string): Status | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  const exact = STATUSES.find((st) => st.toLowerCase() === s);
  if (exact) return exact;
  if (s.startsWith("interview") || s.includes("onsite") || s.includes("phone screen")) return "Interviewing";
  if (s === "oa" || s.includes("assessment") || s.includes("coding test")) return "OA";
  if (s.includes("team")) return "Team matching";
  if (s.includes("wait")) return "Waitlisted";
  if (s.includes("offer")) return "Offer";
  if (s.includes("accept")) return "Accepted";
  if (s.includes("reject") || s.includes("declined")) return "Rejected";
  if (s.includes("withdr")) return "Withdrawn";
  if (s.includes("ghost") || s.includes("no response")) return "Ghosted";
  if (s.includes("wish") || s.includes("to apply") || s.includes("saved")) return "Wishlist";
  if (s.includes("appl") || s.includes("submitted")) return "Applied";
  return null;
}

export const CV_ACCEPT = ".pdf,.doc,.docx";
export const CV_MAX_BYTES = 10 * 1024 * 1024;

/** "Company – YYYY-MM-DD – Position" */
export function cvVersionName(company: string, date: string, position: string): string {
  return [company.trim(), date.trim(), position.trim()].filter(Boolean).join(" – ");
}

/** Ended without an offer. */
export const CLOSED_STATUSES: readonly Status[] = ["Rejected", "Withdrawn", "Ghosted"];

/** Furthest stage reached, set by hand (e.g. rejected after interviews). */
export const REACHED_STAGES = [
  { value: "OA", label: "Online assessment", short: "after OA" },
  { value: "Interviewing", label: "Interviews", short: "after interviews" },
  { value: "Team matching", label: "Team matching", short: "after team matching" },
  { value: "Waitlisted", label: "Waitlist", short: "after waitlist" },
  { value: "Offer", label: "Offer", short: "after an offer" },
] as const;

export type ReachedStage = (typeof REACHED_STAGES)[number]["value"];

export function isReachedStage(value: unknown): value is ReachedStage {
  return REACHED_STAGES.some((s) => s.value === value);
}

export function reachedShort(value: string | null): string | null {
  return REACHED_STAGES.find((s) => s.value === value)?.short ?? null;
}

/** Account rules (form + server). */
export const USERNAME_PATTERN = /^[a-z0-9_-]{3,32}$/;
export const MIN_PASSWORD_LENGTH = 5;
