import {
  ACTIVE_STATUSES,
  RESPONSE_STATUSES,
  STAGE_RANK,
  STATUSES,
  type Status,
} from "./constants";
import type { Application, StatusEvent } from "./db";

export type Count = { label: string; value: number; hint?: string };

export type FlowTone = "root" | "via" | "forward" | "waiting" | "rejected" | "closed";
export type FlowNode = { id: string; label: string; value: number; column: number; tone: FlowTone };
export type FlowLink = { source: string; target: string; value: number };
export type Flow = { nodes: FlowNode[]; links: FlowLink[] };

export type Stats = {
  submitted: number;
  active: number;
  responded: number;
  reachedInterview: number;
  offers: number;
  rejected: number;
  ghosted: number;
  responseRate: number | null;
  interviewRate: number | null;
  flow: Flow;
  byStatus: Count[];
  perWeek: { weekStart: string; label: string; value: number }[];
  byLocation: Count[];
};

const DAY = 86_400_000;

function ratio(n: number, d: number) {
  return d === 0 ? null : n / d;
}

function furthestRank(app: Application, events: StatusEvent[]): number {
  let best = Math.max(STAGE_RANK[app.status] ?? 1, app.reached ? (STAGE_RANK[app.reached] ?? 0) : 0);
  for (const e of events) best = Math.max(best, STAGE_RANK[e.status] ?? 0);
  return best;
}

function mondayOf(dateIso: string): Date {
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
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

// Column by column, top to bottom. "via" nodes are invisible: they carry a band past a stage it skipped.
const FLOW_NODES: Omit<FlowNode, "value">[] = [
  { id: "all", label: "Applications", column: 0, tone: "root" },
  { id: "via-oa", label: "", column: 1, tone: "via" },
  { id: "oa", label: "OA", column: 1, tone: "forward" },
  { id: "waiting", label: "Waiting", column: 1, tone: "waiting" },
  { id: "rejected", label: "Rejected", column: 1, tone: "rejected" },
  { id: "noanswer", label: "No answer", column: 1, tone: "closed" },
  { id: "withdrawn", label: "Withdrawn", column: 1, tone: "closed" },
  { id: "interviews", label: "Interviews", column: 2, tone: "forward" },
  { id: "oa-waiting", label: "Waiting", column: 2, tone: "waiting" },
  { id: "oa-rejected", label: "Rejected", column: 2, tone: "rejected" },
  { id: "oa-noanswer", label: "No answer", column: 2, tone: "closed" },
  { id: "oa-withdrawn", label: "Withdrawn", column: 2, tone: "closed" },
  { id: "offers", label: "Offers", column: 3, tone: "forward" },
  { id: "int-progress", label: "In progress", column: 3, tone: "waiting" },
  { id: "int-waitlisted", label: "Waitlisted", column: 3, tone: "waiting" },
  { id: "int-rejected", label: "Rejected", column: 3, tone: "rejected" },
  { id: "int-noanswer", label: "No answer", column: 3, tone: "closed" },
  { id: "int-withdrawn", label: "Withdrawn", column: 3, tone: "closed" },
  { id: "accepted", label: "Accepted", column: 4, tone: "forward" },
  { id: "deciding", label: "Deciding", column: 4, tone: "waiting" },
  { id: "declined", label: "Declined", column: 4, tone: "closed" },
  { id: "fellthrough", label: "Fell through", column: 4, tone: "closed" },
];

const ORDER = new Map(FLOW_NODES.map((n, i) => [n.id, i]));

function flowPath(app: Application, rank: number, hadOa: boolean): string[] {
  const s = app.status;
  const ended = (prefix: string, open: string) =>
    prefix +
    (s === "Rejected" ? "rejected" : s === "Withdrawn" ? "withdrawn" : s === "Ghosted" ? "noanswer" : open);
  if (rank < 2) return ["all", ended("", "waiting")];
  const path = ["all", hadOa ? "oa" : "via-oa"];
  if (rank < 3) return [...path, ended("oa-", "waiting")];
  path.push("interviews");
  if (rank < 5) return [...path, ended("int-", s === "Waitlisted" ? "waitlisted" : "progress")];
  path.push("offers");
  const end = s === "Accepted" ? "accepted" : s === "Withdrawn" ? "declined" : s === "Rejected" || s === "Ghosted" ? "fellthrough" : "deciding";
  return [...path, end];
}

function buildFlow(apps: Application[], eventsByApp: Map<number, StatusEvent[]>): Flow {
  const nodeCount = new Map<string, number>();
  const linkCount = new Map<string, number>();
  for (const a of apps) {
    const events = eventsByApp.get(a.id) ?? [];
    const rank = furthestRank(a, events);
    const hadOa = rank === 2 || a.status === "OA" || a.reached === "OA" || events.some((e) => e.status === "OA");
    const path = flowPath(a, rank, hadOa);
    path.forEach((id, j) => {
      nodeCount.set(id, (nodeCount.get(id) ?? 0) + 1);
      if (j > 0) linkCount.set(`${path[j - 1]}>${id}`, (linkCount.get(`${path[j - 1]}>${id}`) ?? 0) + 1);
    });
  }
  const nodes = FLOW_NODES.filter((n) => nodeCount.get(n.id)).map((n) => ({ ...n, value: nodeCount.get(n.id) ?? 0 }));
  const links = [...linkCount]
    .map(([key, value]) => {
      const [source, target] = key.split(">");
      return { source, target, value };
    })
    .sort((x, y) => ORDER.get(x.source)! - ORDER.get(y.source)! || ORDER.get(x.target)! - ORDER.get(y.target)!);
  return { nodes, links };
}

export function computeStats(
  apps: Application[],
  events: StatusEvent[],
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
  const reachedInterview = ranks.filter((r) => r >= 3).length;
  const offers = ranks.filter((r) => r >= 5).length;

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
    active: apps.filter((a) => ACTIVE_STATUSES.includes(a.status)).length,
    responded,
    reachedInterview,
    offers,
    rejected: statusCounts.get("Rejected") ?? 0,
    ghosted: statusCounts.get("Ghosted") ?? 0,
    responseRate: ratio(responded, submitted),
    interviewRate: ratio(reachedInterview, submitted),
    flow: buildFlow(submittedApps, eventsByApp),
    byStatus: STATUSES.map((s) => ({ label: s, value: statusCounts.get(s) ?? 0 })).filter((c) => c.value > 0),
    perWeek,
    byLocation: topCounts(submittedApps.map((a) => a.location), 8),
  };
}
