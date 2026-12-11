import {
  ACTIVE_STATUSES,
  RESPONSE_STATUSES,
  STAGE_RANK,
  STATUSES,
  type Status,
} from "./constants";
import type { Application, CvWithUsage, StatusEvent } from "./db";

export type Count = { label: string; value: number; hint?: string };

export type Stats = {
  submitted: number; // everything except Wishlist
  wishlist: number;
  active: number;
  responded: number;
  reachedInterview: number;
  offers: number;
  rejected: number;
  ghosted: number;
  responseRate: number | null;
  interviewRate: number | null;
  funnel: Count[];
  byStatus: Count[];
  perWeek: { weekStart: string; label: string; value: number }[];
  byCv: { label: string; used: number; responded: number; rate: number | null }[];
  byLocation: Count[];
};

const DAY = 86_400_000;

function ratio(n: number, d: number) {
  return d === 0 ? null : n / d;
}

/** Furthest stage ever reached. */
function furthestRank(app: Application, events: StatusEvent[]): number {
  let best = Math.max(STAGE_RANK[app.status] ?? 1, app.reached ? (STAGE_RANK[app.reached] ?? 0) : 0);
  for (const e of events) best = Math.max(best, STAGE_RANK[e.status] ?? 0);
  return best;
}

function mondayOf(dateIso: string): Date {
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  return new Date(d.getTime() - dow * DAY);
}

function topCounts(values: (string | null)[], limit: number, emptyLabel = "Not set"): Count[] {
  const map = new Map<string, number>();
  for (const v of values) {
    const key = v?.trim() || emptyLabel;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (sorted.length <= limit) return sorted.map(([label, value]) => ({ label, value }));
  const head = sorted.slice(0, limit - 1);
  const rest = sorted.slice(limit - 1).reduce((sum, [, v]) => sum + v, 0);
  return [...head.map(([label, value]) => ({ label, value })), { label: "Other", value: rest }];
}

export function computeStats(
  apps: Application[],
  events: StatusEvent[],
  cvs: CvWithUsage[],
  now = new Date(),
): Stats {
  const eventsByApp = new Map<number, StatusEvent[]>();
  for (const e of events) {
    const list = eventsByApp.get(e.application_id) ?? [];
    list.push(e);
    eventsByApp.set(e.application_id, list);
  }

  const submittedApps = apps.filter((a) => a.status !== "Wishlist");
  const submitted = submittedApps.length;
  const responded = submittedApps.filter((a) => RESPONSE_STATUSES.includes(a.status)).length;
  const ranks = submittedApps.map((a) => furthestRank(a, eventsByApp.get(a.id) ?? []));
  const reachedOa = ranks.filter((r) => r >= 2).length;
  const reachedInterview = ranks.filter((r) => r >= 3).length;
  const offers = ranks.filter((r) => r >= 5).length;

  // Last 12 weeks, including this one.
  const WEEKS = 12;
  const thisMonday = mondayOf(now.toISOString());
  const perWeek = Array.from({ length: WEEKS }, (_, i) => {
    const start = new Date(thisMonday.getTime() - (WEEKS - 1 - i) * 7 * DAY);
    return {
      weekStart: start.toISOString().slice(0, 10),
      label: start.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      value: 0,
    };
  });
  for (const a of submittedApps) {
    if (!a.applied_on) continue;
    const key = mondayOf(a.applied_on).toISOString().slice(0, 10);
    const bucket = perWeek.find((w) => w.weekStart === key);
    if (bucket) bucket.value += 1;
  }

  const statusCounts = new Map<Status, number>();
  for (const a of apps) statusCounts.set(a.status, (statusCounts.get(a.status) ?? 0) + 1);

  return {
    submitted,
    wishlist: apps.length - submitted,
    active: apps.filter((a) => ACTIVE_STATUSES.includes(a.status)).length,
    responded,
    reachedInterview,
    offers,
    rejected: statusCounts.get("Rejected") ?? 0,
    ghosted: statusCounts.get("Ghosted") ?? 0,
    responseRate: ratio(responded, submitted),
    interviewRate: ratio(reachedInterview, submitted),
    funnel: [
      { label: "Applied", value: submitted },
      { label: "Heard back", value: responded },
      { label: "OA or further", value: reachedOa },
      { label: "Interviewed", value: reachedInterview },
      { label: "Offer", value: offers },
    ],
    byStatus: STATUSES.map((s) => ({ label: s, value: statusCounts.get(s) ?? 0 })).filter((c) => c.value > 0),
    perWeek,
    byCv: [
      ...cvs.map((c) => ({ label: c.label, used: c.used, responded: c.responded, rate: ratio(c.responded, c.used) })),
      ...(() => {
        const without = submittedApps.filter((a) => a.cv_id === null);
        if (without.length === 0) return [];
        const r = without.filter((a) => RESPONSE_STATUSES.includes(a.status)).length;
        return [{ label: "No CV attached", used: without.length, responded: r, rate: ratio(r, without.length) }];
      })(),
    ].filter((c) => c.used > 0),
    byLocation: topCounts(submittedApps.map((a) => a.location), 8),
  };
}
